# Production AWS High-Availability Deployment Guide

This guide provides a complete, actionable walkthrough for deploying Smith on AWS with high availability. It is intended for SRE/DevOps engineers responsible for production infrastructure.

All deployment MUST go through the Helm chart at `infra/helm/smith/` (GUARDRAILS SIGN #10). Never deploy via raw `kubectl apply` or ad-hoc scripts.

---

## Prerequisites

### Tools

| Tool | Minimum Version | Purpose |
| --- | --- | --- |
| `kubectl` | 1.28+ | Kubernetes cluster interaction |
| `helm` | 3.14+ | Chart deployment and lifecycle |
| `aws` CLI | 2.x | AWS resource provisioning |
| `eksctl` | 0.170+ | EKS cluster creation and node group management |
| `doppler` CLI | 3.x | Secrets injection and management |
| `etcdctl` | 3.5+ | etcd operational tasks (backup, restore, health checks) |

### AWS Services Required

| Service | Purpose |
| --- | --- |
| **EKS** | Kubernetes control plane and worker nodes |
| **RDS (PostgreSQL)** | Document metadata storage (Multi-AZ) |
| **S3** | Document content blobs, loop artifacts, etcd snapshot backups |
| **ALB / NLB** | Ingress load balancing (NLB preferred for Traefik per SIGN #18) |
| **Route 53** | DNS management for smith hostname |
| **ACM** | TLS certificate provisioning |
| **IAM** | IRSA for pod-level S3 and Secrets Manager access |
| **VPC** | Network isolation with public/private subnets across 3 AZs |
| **CloudWatch** | Log aggregation and basic metric collection |

### AWS Account Readiness Checklist

- [ ] VPC with 3 Availability Zones, private and public subnets in each
- [ ] NAT Gateway in each AZ for private subnet egress
- [ ] S3 VPC Gateway Endpoint attached to private route tables
- [ ] ACM certificate issued for your smith domain (e.g., `smith.example.com`)
- [ ] Route 53 hosted zone configured for your domain
- [ ] IAM permissions to create EKS clusters, RDS instances, S3 buckets, and IAM roles

---

## Architecture Overview

### Deployment Topology

```
                        Internet
                           |
                     [Route 53 DNS]
                           |
                    [ACM TLS Cert]
                           |
                  [NLB (public subnets)]
                           |
                    [Traefik Ingress]
                    /              \
            /api -> smith-api     / -> smith-console
                           |
         +-----------------+-----------------+
         |                 |                 |
      AZ-a (us-east-1a) AZ-b (us-east-1b) AZ-c (us-east-1c)
         |                 |                 |
    [system pool]     [system pool]     [system pool]
    smith-api(1+)     smith-api(1+)     smith-core(1+)
    smith-core(1+)    smith-daemon(1)   smith-backup(1)
         |                 |                 |
    [replica pool]    [replica pool]    [replica pool]
    smith-replica     smith-replica     smith-replica
    (ephemeral)       (ephemeral)       (ephemeral)
         |                 |                 |
         +---------+-------+---------+-------+
                   |                 |
            [etcd cluster]    [RDS Multi-AZ]
            (3 EC2 nodes)     (PostgreSQL 16)
                   |
               [S3 Bucket]
          (documents + artifacts)
```

### Component Placement

| Component | Replicas | Pool | Scaling | Notes |
| --- | --- | --- | --- | --- |
| `smith-api` | 3+ | system | HPA (3-40, CPU 55%) | Stateless HTTP API; handles auth, ingress, document CRUD |
| `smith-core` | 3+ | system | HPA (3-30, CPU 60%) | Loop orchestrator; watches etcd, schedules replica Jobs |
| `smith-daemon` | 1 | system | Static | Retention cleanup controller; single instance is sufficient |
| `smith-backup` | 1 | system | Static | Async backup service for etcd snapshots and data export |
| `smith-replica` | 0 (ephemeral) | replica | Cluster autoscaler | Kubernetes Jobs created per-loop by smith-core; bursty workload |
| `etcd` | 3 | dedicated EC2 | Static | External 3-node cluster; anti-affinity across AZs |

---

## EKS Cluster Setup

### Cluster Creation

```bash
eksctl create cluster \
  --name smith-prod \
  --region us-east-1 \
  --version 1.30 \
  --with-oidc \
  --zones us-east-1a,us-east-1b,us-east-1c \
  --vpc-private-subnets subnet-aaa,subnet-bbb,subnet-ccc \
  --vpc-public-subnets subnet-ddd,subnet-eee,subnet-fff \
  --without-nodegroup
```

Enable the OIDC provider (required for IRSA):

```bash
eksctl utils associate-iam-oidc-provider \
  --region us-east-1 \
  --cluster smith-prod \
  --approve
```

### Node Groups

#### System Node Group (control-plane services)

```bash
eksctl create nodegroup \
  --cluster smith-prod \
  --name system \
  --region us-east-1 \
  --node-type m6i.large \
  --nodes 3 \
  --nodes-min 3 \
  --nodes-max 15 \
  --node-zones us-east-1a,us-east-1b,us-east-1c \
  --node-private-networking \
  --node-labels "workload-tier=system" \
  --asg-access
```

#### Replica Node Group (burst workloads)

```bash
eksctl create nodegroup \
  --cluster smith-prod \
  --name replica \
  --region us-east-1 \
  --node-type m6i.xlarge \
  --nodes 3 \
  --nodes-min 3 \
  --nodes-max 45 \
  --node-zones us-east-1a,us-east-1b,us-east-1c \
  --node-private-networking \
  --node-labels "workload-tier=replica" \
  --node-taints "workload-tier=replica:NoSchedule" \
  --asg-access
```

The taint on replica nodes ensures only smith-replica Jobs (which carry matching tolerations) schedule there. This prevents control-plane starvation during burst scaling (see `docs/ops/cluster-autoscaler-prerequisites-runbook.md`, "Control Plane Starvation").

### Cluster Autoscaler

Install the Kubernetes Cluster Autoscaler:

```bash
helm repo add autoscaler https://kubernetes.github.io/autoscaler
helm install cluster-autoscaler autoscaler/cluster-autoscaler \
  --namespace kube-system \
  --set autoDiscovery.clusterName=smith-prod \
  --set awsRegion=us-east-1 \
  --set extraArgs.balance-similar-node-groups=true \
  --set extraArgs.skip-nodes-with-system-pods=false \
  --set extraArgs.scale-down-delay-after-add=10m \
  --set extraArgs.scale-down-unneeded-time=10m
```

Sizing formula from `docs/ops/cluster-autoscaler-prerequisites-runbook.md`:

```
replica_min_nodes = ceil(steady_state_concurrency * replica_request_cpu / node_allocatable_cpu)
replica_max_nodes = ceil(peak_concurrency * replica_request_cpu / node_allocatable_cpu) + surge_buffer
```

For a baseline of 10 steady-state loops at 500m CPU request each on m6i.xlarge (3.5 allocatable vCPU):

```
replica_min_nodes = ceil(10 * 0.5 / 3.5) = 2 (use 3 for AZ spread)
replica_max_nodes = ceil(50 * 0.5 / 3.5) + 1 = 9 (for medium workloads)
```

### IRSA (IAM Roles for Service Accounts)

Create an IAM role for smith-api and smith-backup to access S3:

```bash
eksctl create iamserviceaccount \
  --name smith-prod-api \
  --namespace smith-system \
  --cluster smith-prod \
  --attach-policy-arn arn:aws:iam::ACCOUNT_ID:policy/SmithS3Access \
  --approve \
  --override-existing-serviceaccounts
```

IAM policy `SmithS3Access`:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "s3:GetObject",
        "s3:PutObject",
        "s3:DeleteObject",
        "s3:ListBucket"
      ],
      "Resource": [
        "arn:aws:s3:::smith-prod-documents",
        "arn:aws:s3:::smith-prod-documents/*",
        "arn:aws:s3:::smith-prod-artifacts",
        "arn:aws:s3:::smith-prod-artifacts/*",
        "arn:aws:s3:::smith-prod-backups",
        "arn:aws:s3:::smith-prod-backups/*"
      ]
    }
  ]
}
```

Create a similar IRSA for `smith-prod-replica` service account used by replica Jobs for artifact uploads.

---

## Data Stores

### etcd (HA)

etcd is the authoritative state machine for Smith. It stores loop states, journals, locks, and task contracts (GUARDRAILS SIGN #1). etcd MUST be treated as a critical dependency.

#### Option A: 3-Node etcd on Dedicated EC2 (Recommended)

Provision 3 `m6i.large` EC2 instances, one per AZ, on private subnets with gp3 EBS volumes (100GB, 3000 IOPS).

Example systemd unit for each node (adjust `--name`, `--initial-advertise-peer-urls`, `--listen-peer-urls`, `--listen-client-urls`, `--advertise-client-urls`, and `--initial-cluster`):

```ini
[Unit]
Description=etcd
After=network.target

[Service]
Type=notify
ExecStart=/usr/local/bin/etcd \
  --name etcd-1 \
  --data-dir /var/lib/etcd \
  --listen-peer-urls https://0.0.0.0:2380 \
  --listen-client-urls https://0.0.0.0:2379 \
  --advertise-client-urls https://etcd-1.smith-internal.example.com:2379 \
  --initial-advertise-peer-urls https://etcd-1.smith-internal.example.com:2380 \
  --initial-cluster etcd-1=https://etcd-1.smith-internal.example.com:2380,etcd-2=https://etcd-2.smith-internal.example.com:2380,etcd-3=https://etcd-3.smith-internal.example.com:2380 \
  --initial-cluster-token smith-prod \
  --initial-cluster-state new \
  --client-cert-auth \
  --trusted-ca-file /etc/etcd/ca.pem \
  --cert-file /etc/etcd/server.pem \
  --key-file /etc/etcd/server-key.pem \
  --peer-client-cert-auth \
  --peer-trusted-ca-file /etc/etcd/ca.pem \
  --peer-cert-file /etc/etcd/peer.pem \
  --peer-key-file /etc/etcd/peer-key.pem \
  --auto-compaction-retention 1 \
  --quota-backend-bytes 8589934592
Restart=always
RestartSec=10s
LimitNOFILE=65536

[Install]
WantedBy=multi-user.target
```

Security group for etcd nodes:

| Port | Source | Purpose |
| --- | --- | --- |
| 2379 | EKS worker security group | Client connections from Smith pods |
| 2380 | etcd security group (self) | Peer communication |

**Snapshot backup to S3 (hourly cron):**

```bash
#!/bin/bash
# /etc/cron.d/etcd-backup
ETCDCTL_API=3 etcdctl \
  --endpoints=https://localhost:2379 \
  --cacert=/etc/etcd/ca.pem \
  --cert=/etc/etcd/server.pem \
  --key=/etc/etcd/server-key.pem \
  snapshot save /tmp/etcd-snapshot-$(date +%Y%m%d%H%M%S).db

aws s3 cp /tmp/etcd-snapshot-*.db s3://smith-prod-backups/etcd/ \
  --sse AES256

find /tmp -name "etcd-snapshot-*.db" -mmin +120 -delete
```

#### Option B: Bitnami etcd Helm Chart on EKS

For teams that prefer running etcd on Kubernetes:

```bash
helm repo add bitnami https://charts.bitnami.com/bitnami
helm install smith-etcd bitnami/etcd \
  --namespace smith-system \
  --set replicaCount=3 \
  --set auth.rbac.enabled=false \
  --set persistence.enabled=true \
  --set persistence.size=50Gi \
  --set persistence.storageClass=gp3 \
  --set podAntiAffinityPreset=hard \
  --set resources.requests.cpu=500m \
  --set resources.requests.memory=1Gi
```

Note: Running etcd on EKS means etcd and smith share the same failure domain. Option A provides stronger isolation.

#### etcd TLS Configuration in Helm Values

When using TLS-enabled etcd, configure the smith Helm chart:

```yaml
etcd:
  endpoints:
    - https://etcd-1.smith-internal.example.com:2379
    - https://etcd-2.smith-internal.example.com:2379
    - https://etcd-3.smith-internal.example.com:2379
  tls:
    enabled: true
    caSecretName: smith-etcd-ca
    certSecretName: smith-etcd-client-cert
```

Create the TLS secrets in `smith-system` namespace before deploying:

```bash
kubectl -n smith-system create secret generic smith-etcd-ca \
  --from-file=ca.crt=etcd-ca.pem

kubectl -n smith-system create secret tls smith-etcd-client-cert \
  --cert=etcd-client.pem \
  --key=etcd-client-key.pem
```

### PostgreSQL (RDS)

Smith uses PostgreSQL for document metadata storage when `api.documents.backend=postgres-garage` (GUARDRAILS SIGN #24).

#### RDS Instance Configuration

```bash
aws rds create-db-instance \
  --db-instance-identifier smith-prod-postgres \
  --db-instance-class db.r6g.large \
  --engine postgres \
  --engine-version 16.4 \
  --master-username smith \
  --master-user-password "$(doppler secrets get SMITH_DOCUMENTS_POSTGRES_PASSWORD --plain)" \
  --allocated-storage 100 \
  --storage-type gp3 \
  --iops 3000 \
  --multi-az \
  --db-name smith \
  --vpc-security-group-ids sg-rds-smith \
  --db-subnet-group-name smith-private-subnets \
  --backup-retention-period 14 \
  --preferred-backup-window "03:00-04:00" \
  --preferred-maintenance-window "sun:05:00-sun:06:00" \
  --storage-encrypted \
  --kms-key-id alias/smith-rds \
  --enable-performance-insights \
  --deletion-protection \
  --copy-tags-to-snapshot
```

Key parameters:

| Parameter | Value | Rationale |
| --- | --- | --- |
| Instance class | `db.r6g.large` (2 vCPU, 16 GiB) | Minimum for production; handles up to ~50 concurrent loops |
| Multi-AZ | Yes | Automatic failover for HA |
| Storage | gp3, 100 GiB, 3000 IOPS | Baseline; increase IOPS for heavy document workloads |
| Backup retention | 14 days | Supports PITR within 2-week window |
| Encryption | KMS-managed | Data at rest encryption |

**Security group `sg-rds-smith`:**

| Port | Source | Purpose |
| --- | --- | --- |
| 5432 | EKS worker node security group | Smith API database connections |
| 5432 | Bastion security group (optional) | DBA access for maintenance |

**Connection string format for Smith:**

```
postgres://smith:<password>@smith-prod-postgres.xxxx.us-east-1.rds.amazonaws.com:5432/smith?sslmode=require
```

This is set via `SMITH_DOCUMENTS_POSTGRES_DSN` and managed through Doppler (see Secrets Management section).

The Helm chart value `api.documents.postgres.maxConns` controls the API connection pool. For production with RDS `db.r6g.large` (default 200 max_connections):

```yaml
api:
  documents:
    postgres:
      maxConns: 20
```

### Object Storage

#### Option A: AWS S3 Native (Recommended for Production)

S3 provides built-in HA, durability (11 nines), and eliminates the operational burden of managing Garage in production.

**Create buckets:**

```bash
# Document content blobs
aws s3api create-bucket \
  --bucket smith-prod-documents \
  --region us-east-1

# Loop artifacts
aws s3api create-bucket \
  --bucket smith-prod-artifacts \
  --region us-east-1

# Backups (etcd snapshots, data exports)
aws s3api create-bucket \
  --bucket smith-prod-backups \
  --region us-east-1
```

**Enable versioning on documents bucket:**

```bash
aws s3api put-bucket-versioning \
  --bucket smith-prod-documents \
  --versioning-configuration Status=Enabled
```

**Lifecycle policy (artifacts bucket -- expire old artifacts after 90 days):**

```json
{
  "Rules": [
    {
      "ID": "expire-old-artifacts",
      "Status": "Enabled",
      "Filter": { "Prefix": "smith/loops/" },
      "Expiration": { "Days": 90 },
      "NoncurrentVersionExpiration": { "NoncurrentDays": 30 }
    }
  ]
}
```

```bash
aws s3api put-bucket-lifecycle-configuration \
  --bucket smith-prod-artifacts \
  --lifecycle-configuration file://lifecycle.json
```

**Server-side encryption (default):**

```bash
aws s3api put-bucket-encryption \
  --bucket smith-prod-documents \
  --server-side-encryption-configuration '{
    "Rules": [{"ApplyServerSideEncryptionByDefault": {"SSEAlgorithm": "aws:kms", "KMSMasterKeyID": "alias/smith-s3"}}]
  }'
```

Smith's Garage-compatible S3 client (`SMITH_DOCUMENTS_GARAGE_*` env vars) works with AWS S3 when configured correctly:

```yaml
api:
  documents:
    garage:
      endpoint: "https://s3.us-east-1.amazonaws.com"
      region: us-east-1
      bucket: smith-prod-documents
      forcePathStyle: false  # Use virtual-hosted-style for AWS S3
```

When using IRSA (recommended), leave `accessKeyId` and `secretAccessKey` empty -- the SDK picks up the IRSA role automatically.

#### Option B: Garage Cluster on EC2 (Self-Managed)

For teams requiring S3-compatible self-hosted storage:

- Deploy Garage v2.2.0 on 3+ EC2 instances across AZs.
- Use `replicationFactor: 3` in the Garage config.
- Point `SMITH_DOCUMENTS_GARAGE_ENDPOINT` at an NLB fronting the Garage S3 API port (3900).
- This adds significant operational overhead (layout management, key rotation, capacity planning) compared to S3.

The in-chart Garage (`documentDependencies.garage.enabled`) is NOT recommended for production -- it runs a single-node Garage with replication factor 1.

---

## Networking

### Ingress Architecture (Traefik behind NLB)

Per GUARDRAILS SIGN #18, Smith uses Traefik with path-based routing. In production on AWS, Traefik runs behind a Network Load Balancer.

**Install Traefik:**

```bash
helm repo add traefik https://traefik.github.io/charts
helm install traefik traefik/traefik \
  --namespace traefik-system --create-namespace \
  --set service.type=LoadBalancer \
  --set service.annotations."service\.beta\.kubernetes\.io/aws-load-balancer-type"=nlb \
  --set service.annotations."service\.beta\.kubernetes\.io/aws-load-balancer-scheme"=internet-facing \
  --set service.annotations."service\.beta\.kubernetes\.io/aws-load-balancer-cross-zone-load-balancing-enabled"=true \
  --set service.annotations."service\.beta\.kubernetes\.io/aws-load-balancer-ssl-cert"=arn:aws:acm:us-east-1:ACCOUNT_ID:certificate/CERT_ID \
  --set service.annotations."service\.beta\.kubernetes\.io/aws-load-balancer-ssl-ports"=443 \
  --set service.annotations."service\.beta\.kubernetes\.io/aws-load-balancer-backend-protocol"=tcp \
  --set deployment.replicas=2 \
  --set podDisruptionBudget.enabled=true \
  --set podDisruptionBudget.minAvailable=1
```

**TLS termination:** TLS terminates at the NLB using the ACM certificate. Traffic from NLB to Traefik is unencrypted within the VPC (port 80). Alternatively, configure Traefik with TLS passthrough and terminate at Traefik using cert-manager.

**Install cert-manager (if using Traefik-level TLS):**

```bash
helm repo add jetstack https://charts.jetstack.io
helm install cert-manager jetstack/cert-manager \
  --namespace cert-manager --create-namespace \
  --set crds.enabled=true
```

### DNS Configuration

Create a Route 53 alias record pointing to the NLB:

```bash
aws route53 change-resource-record-sets \
  --hosted-zone-id Z0123456789 \
  --change-batch '{
    "Changes": [{
      "Action": "CREATE",
      "ResourceRecordSet": {
        "Name": "smith.example.com",
        "Type": "A",
        "AliasTarget": {
          "HostedZoneId": "Z26RNL4JYFTOTI",
          "DNSName": "smith-nlb-xxxx.elb.us-east-1.amazonaws.com",
          "EvaluateTargetHealth": true
        }
      }
    }]
  }'
```

### Security Groups Summary

| Security Group | Inbound | Source | Purpose |
| --- | --- | --- | --- |
| `sg-nlb` | 443 | 0.0.0.0/0 | Public HTTPS ingress |
| `sg-eks-workers` | All | `sg-eks-workers` (self) | Pod-to-pod communication |
| `sg-eks-workers` | 443 | EKS control plane SG | API server to kubelet |
| `sg-rds-smith` | 5432 | `sg-eks-workers` | Postgres from Smith pods |
| `sg-etcd` | 2379 | `sg-eks-workers` | etcd client from Smith pods |
| `sg-etcd` | 2380 | `sg-etcd` (self) | etcd peer communication |

### S3 VPC Endpoint

Ensure an S3 Gateway Endpoint is attached to the private subnet route tables. This keeps S3 traffic off the public internet and avoids NAT Gateway data transfer charges:

```bash
aws ec2 create-vpc-endpoint \
  --vpc-id vpc-xxxxx \
  --service-name com.amazonaws.us-east-1.s3 \
  --route-table-ids rtb-private-a rtb-private-b rtb-private-c
```

---

## Helm Values for Production

Create `infra/helm/smith/values/production-aws.yaml`. This file is the complete production overlay applied on top of the chart defaults in `values.yaml`.

```yaml
# values/production-aws.yaml
# Production AWS High-Availability overlay for Smith
# Usage:
#   helm upgrade --install smith ./infra/helm/smith \
#     -n smith-system --create-namespace \
#     -f ./infra/helm/smith/values/production-aws.yaml \
#     --wait --timeout 10m

# -- Doppler Secrets Integration --
# Requires the Doppler Kubernetes operator installed in-cluster.
# The operator syncs secrets from Doppler project/config into K8s Secrets.
# See: https://docs.doppler.com/docs/kubernetes-operator
doppler:
  enabled: true
  project: smith
  config: prod
  tokenSecretName: doppler-token-smith

# -- Global --
global:
  environment: prod
  imagePullSecrets:
    - name: ghcr-pull-secret
  featureFlags:
    loopPolicyConfig: true
    operatorOverrides: true
    auditStream: true
    interactiveAttach: false

# -- etcd --
# External 3-node TLS-enabled cluster on dedicated EC2 instances.
etcd:
  endpoints:
    - https://etcd-1.smith-internal.example.com:2379
    - https://etcd-2.smith-internal.example.com:2379
    - https://etcd-3.smith-internal.example.com:2379
  tls:
    enabled: true
    caSecretName: smith-etcd-ca
    certSecretName: smith-etcd-client-cert

# -- Secrets --
# Doppler syncs into this K8s Secret via DopplerSecret CRD.
secrets:
  existingSecret: smith-prod-runtime
  create: false

# -- smith-core (loop orchestrator) --
core:
  replicaCount: 3
  enabled: true
  autoscaling:
    enabled: true
    minReplicas: 3
    maxReplicas: 30
    targetCPUUtilizationPercentage: 60
    targetMemoryUtilizationPercentage: 70
    scaleUpStabilizationWindowSeconds: 0
    scaleDownStabilizationWindowSeconds: 600
  image:
    repository: ghcr.io/smith/core
    tag: v0.9.1  # Pin to immutable release tag
    pullPolicy: IfNotPresent
  replicaImage:
    repository: ghcr.io/smith/replica
    tag: v0.9.1
    pullPolicy: IfNotPresent
  workspaceSeedImage:
    repository: ghcr.io/smith/skills
    tag: v0.9.1
    pullPolicy: IfNotPresent
  loopPolicy:
    maxAttempts: 5
    backoffInitial: 10s
    backoffMax: 2m
    timeout: 45m
    terminateOnError: false
  resources:
    requests:
      cpu: 500m
      memory: 512Mi
    limits:
      cpu: "2"
      memory: 2Gi
  replicaTemplate:
    serviceAccountName: smith-prod-replica
    resources:
      requests:
        cpu: 500m
        memory: 1Gi
      limits:
        cpu: "2"
        memory: 2Gi
    nodeSelector:
      workload-tier: replica
    tolerations:
      - key: workload-tier
        operator: Equal
        value: replica
        effect: NoSchedule
    env:
      - name: SMITH_REPLICA_LOG_LEVEL
        value: info
      - name: SMITH_LOOP_MAX_ITERATIONS
        value: "30"
      - name: SMITH_LOOP_ITERATION_WAIT
        value: "2s"
  env:
    - name: SMITH_GITHUB_APP_PRIVATE_KEY_SECRET_NAME
      value: "smith-github-app"
    - name: SMITH_GITHUB_APP_PRIVATE_KEY_SECRET_KEY
      value: "private_key"

# -- smith-api (control plane API) --
api:
  replicaCount: 3
  enabled: true
  autoscaling:
    enabled: true
    minReplicas: 3
    maxReplicas: 40
    targetCPUUtilizationPercentage: 55
    targetMemoryUtilizationPercentage: 65
    scaleUpStabilizationWindowSeconds: 0
    scaleDownStabilizationWindowSeconds: 300
  image:
    repository: ghcr.io/smith/api
    tag: v0.9.1
    pullPolicy: IfNotPresent
  resources:
    requests:
      cpu: 500m
      memory: 512Mi
    limits:
      cpu: "2"
      memory: 2Gi
  featureFlags:
    tasks: true
    tasksKanban: true
    featureCapability: false
    providerClaude: true
    providerGemini: false
  documents:
    backend: postgres-garage
    postgres:
      # DSN is injected from Doppler-managed secret via documentDependencies.credentials.
      maxConns: 20
    garage:
      # AWS S3 native endpoint. When using IRSA, leave accessKeyId/secretAccessKey empty.
      endpoint: "https://s3.us-east-1.amazonaws.com"
      region: us-east-1
      bucket: smith-prod-documents
      forcePathStyle: false
    watchPollInterval: 2s
    migration:
      backfillOnStartup: false   # Disable in production after migration is complete
      readThroughOnMiss: false    # Disable after migration verification
      mergeListFallback: false    # Disable after migration verification
      dualWriteEtcd: false        # No shadow writes in production
  env:
    - name: SMITH_GITHUB_APP_ID
      value: "YOUR_GITHUB_APP_ID"
    - name: SMITH_GITHUB_APP_INSTALL_URL
      value: "https://github.com/apps/your-app/installations/new"
    - name: SMITH_GITHUB_APP_PRIVATE_KEY
      valueFrom:
        secretKeyRef:
          name: smith-github-app
          key: private_key
    - name: SMITH_ALLOWED_GITHUB_LOGINS
      value: ""  # Set to restrict OAuth logins; empty allows all authenticated users

# -- smith-daemon (retention cleanup) --
daemon:
  replicaCount: 1
  enabled: true
  image:
    repository: ghcr.io/smith/daemon
    tag: v0.9.1
    pullPolicy: IfNotPresent
  resources:
    requests:
      cpu: 250m
      memory: 256Mi
    limits:
      cpu: "1"
      memory: 512Mi
  cleanup:
    interval: 10m
    timeout: 30s
    dryRun: false
    maxDeletes: 200
    retention:
      flatline: 48h
      cancelled: 48h
      synced: 168h

# -- smith-backup (async backup service) --
backup:
  enabled: true
  replicaCount: 1
  image:
    repository: ghcr.io/smith/backup
    tag: v0.9.1
    pullPolicy: IfNotPresent
  resources:
    requests:
      cpu: 250m
      memory: 256Mi
    limits:
      cpu: "1"
      memory: 1Gi

# -- smith-bootstrap (one-shot init job) --
bootstrap:
  enabled: true
  runOnUpgrade: true
  withIssueStoreBootstrap: true
  withAuthBootstrap: false
  image:
    repository: ghcr.io/smith/bootstrap
    tag: v0.9.1
    pullPolicy: IfNotPresent

# -- Document Dependencies --
# In production, use EXTERNAL RDS and S3. Do NOT enable in-chart dependencies.
documentDependencies:
  postgres:
    enabled: false   # Using external RDS
  garage:
    enabled: false   # Using AWS S3
  credentials:
    existingSecret: smith-prod-documents
    # Doppler syncs DSN and S3 credentials into this secret.
    # Required keys: postgres_dsn, garage_access_key_id, garage_secret_access_key
    # When using IRSA for S3, garage_access_key_id and garage_secret_access_key can be empty.

# -- Ingress --
ingress:
  enabled: true
  className: traefik
  host: smith.example.com
  annotations:
    traefik.ingress.kubernetes.io/router.entrypoints: web,websecure
  expose:
    api: true
    auth: true
  paths:
    api: /api
    auth: /auth
  tls:
    - hosts:
        - smith.example.com
      secretName: smith-tls

# -- RBAC --
rbac:
  create: true
```

### PodDisruptionBudget

The chart does not include PDB templates by default. Create PDBs manually for production:

```yaml
# pdb-api.yaml
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: smith-api-pdb
  namespace: smith-system
spec:
  minAvailable: 1
  selector:
    matchLabels:
      app.kubernetes.io/name: smith
      app.kubernetes.io/component: api
---
# pdb-core.yaml
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: smith-core-pdb
  namespace: smith-system
spec:
  minAvailable: 1
  selector:
    matchLabels:
      app.kubernetes.io/name: smith
      app.kubernetes.io/component: core
```

Apply before the Helm release:

```bash
kubectl apply -f pdb-api.yaml -f pdb-core.yaml
```

### Priority Classes

Protect control-plane pods from preemption during node pressure:

```yaml
# priority-classes.yaml
apiVersion: scheduling.k8s.io/v1
kind: PriorityClass
metadata:
  name: smith-control-plane
value: 1000000
globalDefault: false
description: "Priority for smith control-plane pods (api, core, daemon)"
---
apiVersion: scheduling.k8s.io/v1
kind: PriorityClass
metadata:
  name: smith-replica
value: 100000
globalDefault: false
description: "Priority for smith-replica burst workload pods"
```

---

## Secrets Management

### Doppler Project Setup

Per GUARDRAILS SIGN #6, #19, and #20, all credentials live in Doppler and sync into Kubernetes Secrets.

1. Create the Doppler project and config:

```bash
doppler projects create smith
doppler configs create --project smith --config prod
```

2. Set all production secrets in Doppler:

```bash
doppler secrets set --project smith --config prod \
  SMITH_OPERATOR_TOKEN="<operator-bearer-token>" \
  SMITH_DOCUMENTS_POSTGRES_DSN="postgres://smith:<pw>@smith-prod-postgres.xxxx.us-east-1.rds.amazonaws.com:5432/smith?sslmode=require" \
  SMITH_DOCUMENTS_GARAGE_ACCESS_KEY_ID="<s3-access-key-or-empty-for-irsa>" \
  SMITH_DOCUMENTS_GARAGE_SECRET_ACCESS_KEY="<s3-secret-key-or-empty-for-irsa>" \
  SMITH_GITHUB_OAUTH_CLIENT_ID="<oidc-client-id>" \
  SMITH_GITHUB_OAUTH_CLIENT_SECRET="<oidc-client-secret>" \
  SMITH_GITHUB_OAUTH_AUTHORIZE_URL="https://keycloak.example.com/realms/smith/protocol/openid-connect/auth" \
  SMITH_GITHUB_OAUTH_TOKEN_URL="https://keycloak.example.com/realms/smith/protocol/openid-connect/token" \
  SMITH_GITHUB_OAUTH_USER_URL="https://keycloak.example.com/realms/smith/protocol/openid-connect/userinfo" \
  SMITH_GITHUB_OAUTH_REDIRECT_URL="https://smith.example.com/auth/oidc/callback" \
  SMITH_AUTH_PROVIDER_LABEL="Sign in with SSO" \
  SMITH_AUTH_OAUTH_USER_ID_CLAIM="sub" \
  SMITH_AUTH_OAUTH_LOGIN_CLAIM="preferred_username"
```

3. Install the Doppler Kubernetes operator:

```bash
helm repo add doppler https://helm.doppler.com
helm install doppler-operator doppler/doppler-operator \
  --namespace doppler-system --create-namespace
```

4. Create the Doppler service token secret:

```bash
kubectl -n smith-system create secret generic doppler-token-smith \
  --from-literal=serviceToken="$(doppler configs tokens create prod-k8s --project smith --config prod --plain)"
```

When `doppler.enabled=true`, the Helm chart creates `DopplerSecret` CRDs that sync Doppler secrets into:
- `smith-prod-runtime` (runtime credentials, OAuth config)
- `smith-prod-documents` (Postgres DSN, S3 credentials)

### GitHub App Private Key

The GitHub App private key is stored separately (it is a PEM file, not a simple string):

```bash
kubectl -n smith-system create secret generic smith-github-app \
  --from-file=private_key=github-app-private-key.pem
```

This secret is referenced by both `smith-api` and `smith-core` via env var overrides in the values file.

### Secret Rotation Procedure

1. Update the secret value in Doppler.
2. The Doppler operator detects the change and updates the Kubernetes Secret.
3. New pods pick up the rotated secret automatically. Running pods retain their original values.
4. For immediate propagation, perform a rolling restart:

```bash
kubectl -n smith-system rollout restart deployment smith-smith-api
kubectl -n smith-system rollout restart deployment smith-smith-core
```

5. Never rotate secrets and Helm chart structure in the same deployment window (see `docs/ops/helm-upgrade-rollback-runbook.md`, "Zero-Downtime Guidance").

### Kubernetes Secrets Encryption at Rest

Enable envelope encryption for Kubernetes Secrets using AWS KMS:

```yaml
# encryption-config.yaml (EKS control plane)
apiVersion: apiserver.config.k8s.io/v1
kind: EncryptionConfiguration
resources:
  - resources:
      - secrets
    providers:
      - kms:
          apiVersion: v2
          name: aws-kms
          endpoint: unix:///var/run/kmsplugin/socket.sock
      - identity: {}
```

For EKS, enable envelope encryption at cluster creation or update:

```bash
aws eks associate-encryption-config \
  --cluster-name smith-prod \
  --encryption-config '[{"resources":["secrets"],"provider":{"keyArn":"arn:aws:kms:us-east-1:ACCOUNT_ID:key/KEY_ID"}}]'
```

---

## Monitoring and Alerting

### Key Metrics

| Metric | Source | Threshold | Meaning |
| --- | --- | --- | --- |
| Loop dispatch rate | smith-core `/metrics` | Baseline varies | Rate of new loops being scheduled |
| Loop flatline rate | smith-core `/metrics` | > 0 sustained | Loops failing guardrail/validation checks |
| API request latency p99 | smith-api `/metrics` | < 500ms | Control plane responsiveness |
| API 5xx error rate | smith-api `/metrics` | < 1% of requests | Server error ratio |
| etcd leader changes | etcd `/metrics` `etcd_server_leader_changes_seen_total` | < 1/hour | Cluster stability |
| etcd DB size | etcd `/metrics` `etcd_mvcc_db_total_size_in_bytes` | < 6 GiB (of 8 GiB quota) | Storage pressure |
| RDS connections | CloudWatch `DatabaseConnections` | < 80% of max | Connection pool health |
| RDS CPU | CloudWatch `CPUUtilization` | < 70% sustained | Database compute headroom |
| S3 error rate | CloudWatch `4xxErrors`, `5xxErrors` | < 0.1% | Object storage health |
| Replica pods pending | `kubectl` / kube-state-metrics | 0 sustained > 5min | Cluster capacity issue |
| HPA current/desired | kube-state-metrics | Desired == Current | Scaling lag |

### Prometheus ServiceMonitor

If using the Prometheus Operator, create ServiceMonitors for smith components:

```yaml
apiVersion: monitoring.coreos.com/v1
kind: ServiceMonitor
metadata:
  name: smith-api
  namespace: smith-system
  labels:
    release: prometheus
spec:
  selector:
    matchLabels:
      app.kubernetes.io/name: smith
      app.kubernetes.io/component: api
  endpoints:
    - port: http
      path: /metrics
      interval: 30s
---
apiVersion: monitoring.coreos.com/v1
kind: ServiceMonitor
metadata:
  name: smith-core
  namespace: smith-system
  labels:
    release: prometheus
spec:
  selector:
    matchLabels:
      app.kubernetes.io/name: smith
      app.kubernetes.io/component: core
  endpoints:
    - port: metrics
      path: /metrics
      interval: 30s
```

### Grafana Dashboard Recommendations

Create dashboards for:

1. **Smith Control Plane** -- API request rate/latency/errors, core dispatch rate, active loop count, daemon cleanup pass duration.
2. **Smith Replicas** -- Active replica Jobs, pending pods, pod startup latency, completion rate, resource utilization.
3. **etcd Health** -- Leader election count, proposal committed/applied rates, DB size, WAL fsync duration, gRPC request rate.
4. **Data Stores** -- RDS CPU/memory/connections/IOPS, S3 request counts/latency/errors.

### Alert Rules

Configure alerts in Prometheus Alertmanager or PagerDuty/OpsGenie:

```yaml
# prometheus-rules.yaml
apiVersion: monitoring.coreos.com/v1
kind: PrometheusRule
metadata:
  name: smith-alerts
  namespace: smith-system
spec:
  groups:
    - name: smith.critical
      rules:
        - alert: EtcdQuorumLoss
          expr: etcd_server_has_leader == 0
          for: 1m
          labels:
            severity: critical
          annotations:
            summary: "etcd cluster has lost quorum"
            runbook: "Check etcd node health across all 3 AZs. Restore from snapshot if needed."

        - alert: SmithAPI5xxSpike
          expr: rate(smith_api_http_requests_total{code=~"5.."}[5m]) / rate(smith_api_http_requests_total[5m]) > 0.05
          for: 3m
          labels:
            severity: critical
          annotations:
            summary: "Smith API 5xx error rate exceeds 5%"
            runbook: "Check API pod logs, etcd connectivity, and RDS health."

        - alert: ReplicaPodsPendingTooLong
          expr: kube_pod_status_phase{namespace="smith-system", phase="Pending"} > 0
          for: 5m
          labels:
            severity: warning
          annotations:
            summary: "Smith replica pods pending for more than 5 minutes"
            runbook: "Check cluster autoscaler logs, node pool capacity, and pod scheduling events."

        - alert: EtcdDBSizeHigh
          expr: etcd_mvcc_db_total_size_in_bytes > 6442450944
          for: 10m
          labels:
            severity: warning
          annotations:
            summary: "etcd DB size exceeds 6 GiB (quota is 8 GiB)"
            runbook: "Run etcd compaction and defragmentation. Review loop/journal retention."

        - alert: RDSConnectionsHigh
          expr: aws_rds_database_connections_average > 160
          for: 5m
          labels:
            severity: warning
          annotations:
            summary: "RDS connections approaching limit"
            runbook: "Review api.documents.postgres.maxConns. Consider scaling RDS instance."

        - alert: SmithCoreLoopFlatlineRate
          expr: rate(smith_core_loop_flatline_total[5m]) > 0
          for: 10m
          labels:
            severity: warning
          annotations:
            summary: "Sustained loop flatline rate -- loops failing validation/guardrails"
            runbook: "Check guardrails presence in target repos. Review loop creation payloads."
```

---

## Disaster Recovery

### Recovery Targets

| Metric | Target | Notes |
| --- | --- | --- |
| **RTO** (Recovery Time Objective) | < 15 minutes | Time to restore API availability |
| **RPO** (Recovery Point Objective) | < 1 hour | Maximum data loss window |

These targets assume automated etcd snapshots every hour and RDS continuous backup with PITR.

### etcd Snapshot Restore

Reference: `docs/ops/backup-restore-dr-runbook.md`

1. **Identify the latest snapshot:**

```bash
aws s3 ls s3://smith-prod-backups/etcd/ --recursive | sort | tail -5
```

2. **Download the snapshot:**

```bash
aws s3 cp s3://smith-prod-backups/etcd/etcd-snapshot-20260410120000.db /tmp/restore.db
```

3. **Verify snapshot integrity:**

```bash
etcdutl snapshot status /tmp/restore.db --write-out=table
```

4. **Restore on each etcd node** (must be done on all 3 nodes with the cluster stopped):

```bash
# On each node, stop etcd first, then:
etcdutl snapshot restore /tmp/restore.db \
  --name etcd-1 \
  --initial-cluster etcd-1=https://etcd-1.smith-internal.example.com:2380,etcd-2=https://etcd-2.smith-internal.example.com:2380,etcd-3=https://etcd-3.smith-internal.example.com:2380 \
  --initial-cluster-token smith-prod \
  --initial-advertise-peer-urls https://etcd-1.smith-internal.example.com:2380 \
  --data-dir /var/lib/etcd-restored

# Move restored data into place
mv /var/lib/etcd /var/lib/etcd-old
mv /var/lib/etcd-restored /var/lib/etcd

# Restart etcd
systemctl restart etcd
```

5. **Verify cluster health:**

```bash
etcdctl endpoint health --endpoints=https://etcd-1:2379,https://etcd-2:2379,https://etcd-3:2379 --cluster
```

6. **Restart Smith components** to reconnect to restored etcd:

```bash
kubectl -n smith-system rollout restart deployment smith-smith-core
kubectl -n smith-system rollout restart deployment smith-smith-api
kubectl -n smith-system rollout restart deployment smith-smith-daemon
```

### RDS Point-in-Time Recovery

1. **Identify the target restore time** (within the 14-day backup retention window).

2. **Create a new RDS instance from PITR:**

```bash
aws rds restore-db-instance-to-point-in-time \
  --source-db-instance-identifier smith-prod-postgres \
  --target-db-instance-identifier smith-prod-postgres-restored \
  --restore-time "2026-04-10T11:00:00Z" \
  --db-instance-class db.r6g.large \
  --multi-az \
  --vpc-security-group-ids sg-rds-smith
```

3. **Update the Postgres DSN** in Doppler to point to the restored instance.

4. **Restart smith-api** to pick up the new DSN:

```bash
kubectl -n smith-system rollout restart deployment smith-smith-api
```

5. **Validate** document operations via the API health endpoint and a test document create/read.

6. **Decommission the old instance** once validated.

### Cross-Region Backup Replication

Enable S3 Cross-Region Replication (CRR) for the backups bucket:

```bash
# Enable versioning (required for CRR)
aws s3api put-bucket-versioning \
  --bucket smith-prod-backups \
  --versioning-configuration Status=Enabled

# Create destination bucket in DR region
aws s3api create-bucket \
  --bucket smith-dr-backups \
  --region us-west-2 \
  --create-bucket-configuration LocationConstraint=us-west-2

aws s3api put-bucket-versioning \
  --bucket smith-dr-backups \
  --versioning-configuration Status=Enabled
```

Configure a replication rule via the AWS console or CLI to replicate `s3://smith-prod-backups/` to `s3://smith-dr-backups/`.

### DR Drill

Run the automated DR drill from `docs/ops/backup-restore-dr-runbook.md` quarterly in a staging environment:

```bash
SMITH_ETCD_NAMESPACE=smith-system \
SMITH_ETCD_RELEASE_NAME=smith-etcd \
./scripts/integration/dr-restore-drill.sh
```

Review the `dr-report.json` output for RTO/RPO values and compare against targets.

---

## Upgrade Procedures

### Pre-Upgrade Checklist

From `docs/ops/helm-upgrade-rollback-runbook.md`:

1. Confirm context: `kubectl config current-context`
2. Lint chart: `helm lint ./infra/helm/smith -f ./infra/helm/smith/values/production-aws.yaml`
3. Render and review: `helm template smith ./infra/helm/smith -n smith-system -f ./infra/helm/smith/values/production-aws.yaml > /tmp/smith-prod-review.yaml`
4. Verify runtime secret: `kubectl -n smith-system get secret smith-prod-runtime`
5. Verify document credentials: `kubectl -n smith-system get secret smith-prod-documents`
6. Capture baseline: `helm -n smith-system history smith`

### Rolling Upgrade

```bash
helm upgrade --install smith ./infra/helm/smith \
  -n smith-system \
  --create-namespace \
  -f ./infra/helm/smith/values/production-aws.yaml \
  --wait --timeout 10m
```

### Post-Upgrade Verification

```bash
helm -n smith-system status smith
kubectl -n smith-system rollout status deploy/smith-smith-api --timeout=5m
kubectl -n smith-system rollout status deploy/smith-smith-core --timeout=5m
kubectl -n smith-system rollout status deploy/smith-smith-daemon --timeout=5m
kubectl -n smith-system get pods
```

Verify API health:

```bash
kubectl -n smith-system run smith-healthcheck --rm -i --restart=Never \
  --image=curlimages/curl:8.12.1 \
  --command -- sh -c 'curl -sf http://smith-smith-api:8080/readyz && echo OK'
```

### Database Migrations

Smith handles database migrations automatically on API startup. When `api.documents.migration.backfillOnStartup=true`, the API runs etcd-to-Postgres/Garage backfill on boot. For production, once the migration is verified complete, set all migration flags to `false`:

```yaml
api:
  documents:
    migration:
      backfillOnStartup: false
      readThroughOnMiss: false
      mergeListFallback: false
      dualWriteEtcd: false
```

### Rollback Procedure

1. Identify the target revision:

```bash
helm -n smith-system history smith
```

2. Roll back:

```bash
helm -n smith-system rollback smith <REVISION> --wait --timeout 10m
```

3. Re-verify all deployments and API health.

4. Record the failed revision and root cause in incident notes.

### Canary Deployment for smith-api

For high-risk API changes, use a canary strategy:

1. Deploy the new version with a separate release name:

```bash
helm install smith-canary ./infra/helm/smith \
  -n smith-system \
  -f ./infra/helm/smith/values/production-aws.yaml \
  --set api.replicaCount=1 \
  --set core.enabled=false \
  --set daemon.enabled=false \
  --set backup.enabled=false \
  --set bootstrap.enabled=false \
  --set ingress.enabled=false \
  --set api.image.tag=v0.9.2-rc1
```

2. Port-forward to the canary and run smoke tests:

```bash
kubectl -n smith-system port-forward svc/smith-canary-api 8080:8080
curl http://localhost:8080/readyz
curl http://localhost:8080/v1/health
```

3. If validated, promote the new tag to the primary release:

```bash
helm upgrade smith ./infra/helm/smith \
  -n smith-system \
  -f ./infra/helm/smith/values/production-aws.yaml \
  --set api.image.tag=v0.9.2
```

4. Remove the canary:

```bash
helm uninstall smith-canary -n smith-system
```

---

## Capacity Planning

### Sizing Guidelines by Workload Tier

| Tier | Concurrent Loops | EKS System Nodes | EKS Replica Nodes | RDS Instance | etcd Nodes |
| --- | --- | --- | --- | --- | --- |
| **Small** | < 10 | 3x m6i.large | 3-6x m6i.xlarge | db.r6g.large | 3x m6i.large |
| **Medium** | 10-50 | 3-6x m6i.large | 6-15x m6i.xlarge | db.r6g.xlarge | 3x m6i.large |
| **Large** | 50-200 | 6-15x m6i.xlarge | 15-45x m6i.xlarge | db.r6g.2xlarge | 3x m6i.xlarge |

### HPA Configuration by Tier

From `docs/ops/deployment-recommendations.md`:

| Component | Small | Medium | Large |
| --- | --- | --- | --- |
| smith-core min/max | 2/5 | 3/15 | 3/30 |
| smith-api min/max | 2/5 | 3/20 | 3/40 |
| smith-daemon | 1 | 1 | 1-2 |

### etcd Storage Growth

- Each loop creates state keys, journal entries, and lock records.
- Estimated size per loop lifecycle: ~50-100 KiB.
- At 100 loops/day with 48h retention: ~10-20 MiB active working set.
- Set etcd quota to 8 GiB (`--quota-backend-bytes=8589934592`).
- Enable auto-compaction with 1-hour retention (`--auto-compaction-retention=1`).
- Monitor `etcd_mvcc_db_total_size_in_bytes` and alert at 75% of quota.

### RDS Storage and IOPS Planning

| Tier | Storage | IOPS | Max Connections |
| --- | --- | --- | --- |
| Small | 50 GiB gp3 | 3000 (baseline) | 200 |
| Medium | 100 GiB gp3 | 3000-6000 | 400 |
| Large | 200 GiB gp3 | 6000-10000 | 800 |

Smith API pool size (`api.documents.postgres.maxConns`) should be set to `(RDS_max_connections / number_of_api_replicas) * 0.7`. For example, with 3 API replicas and 200 max connections: `(200 / 3) * 0.7 = ~46`. Start with 20 and increase based on observed connection pressure.

### S3 Storage Estimation

| Data Type | Growth Rate | Retention | Estimated Monthly |
| --- | --- | --- | --- |
| Document blobs | ~1 MiB per document | Indefinite | 1-10 GiB (small), 10-100 GiB (medium) |
| Loop artifacts | ~5-50 MiB per loop | 90 days (lifecycle policy) | 5-50 GiB (small), 50-500 GiB (medium) |
| etcd snapshots | ~50-200 MiB per snapshot | 30 days | 1-5 GiB |

S3 costs are negligible for most deployments. Enable Intelligent-Tiering for the artifacts bucket if cost optimization is needed.

---

## Deployment Walkthrough (End-to-End)

This section provides the complete ordered sequence to deploy Smith in production for the first time.

### 1. Provision AWS Infrastructure

```bash
# VPC, subnets, NAT Gateways, S3 endpoint (use Terraform or CloudFormation)
# EKS cluster
eksctl create cluster --name smith-prod --region us-east-1 --with-oidc --without-nodegroup
# Node groups (system + replica)
# RDS PostgreSQL Multi-AZ
# S3 buckets (documents, artifacts, backups)
# etcd EC2 instances (3x across AZs)
# Security groups per the networking section
```

### 2. Configure DNS and TLS

```bash
# ACM certificate for smith.example.com
# Route 53 alias record to NLB
```

### 3. Install Cluster Dependencies

```bash
# Traefik ingress controller
# Cluster autoscaler
# Doppler operator
# Prometheus + Grafana (optional)
# cert-manager (if using Traefik TLS)
```

### 4. Configure Secrets

```bash
# Doppler project/config setup
# doppler-token-smith K8s secret
# smith-github-app K8s secret (PEM file)
# smith-etcd-ca and smith-etcd-client-cert K8s secrets (if TLS etcd)
```

### 5. Create Namespace and Deploy

```bash
kubectl create namespace smith-system

helm upgrade --install smith ./infra/helm/smith \
  -n smith-system \
  -f ./infra/helm/smith/values/production-aws.yaml \
  --wait --timeout 10m
```

### 6. Post-Deploy Verification

```bash
helm -n smith-system status smith
kubectl -n smith-system get pods
kubectl -n smith-system rollout status deploy/smith-smith-api --timeout=5m
kubectl -n smith-system rollout status deploy/smith-smith-core --timeout=5m
```

### 7. Smoke Test

```bash
# Verify API health
curl -sf https://smith.example.com/api/readyz

# Verify auth flow (browser)
# Navigate to https://smith.example.com and complete OIDC login
```

---

## Related Documentation

- `docs/ops/deployment-recommendations.md` -- Capacity and HPA guidance
- `docs/ops/cluster-autoscaler-prerequisites-runbook.md` -- Autoscaler failure modes
- `docs/ops/helm-upgrade-rollback-runbook.md` -- Upgrade/rollback procedures
- `docs/ops/backup-restore-dr-runbook.md` -- DR drill script and validation
- `docs/ops/environment-variables.md` -- Complete environment variable reference
- `docs/architecture/system-overview.md` -- Service topology and execution flow
- `docs/security/security-overview.md` -- Authentication and credential model
- `GUARDRAILS.md` -- Safety constraints (SIGN #1 etcd, #6 secrets, #10 Helm, #18 Traefik, #19 Doppler, #24 Postgres+Garage)
