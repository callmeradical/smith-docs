# Compliance Checklist

This document maps SOC2-relevant controls to smith features and points to the evidence that demonstrates each control.

## SOC2 Control Mapping

| Control Area | Smith Feature | Evidence Location |
| --- | --- | --- |
| **CC6.1 -- Logical Access** | OIDC/Keycloak authentication with configurable claim mapping; GitHub OAuth; operator token bearer auth | `cmd/smith-api/handlers_auth_github_oauth.go`, GUARDRAILS SIGN #33 |
| **CC6.1 -- User Provisioning** | Users provisioned via OIDC sign-in with `UpsertUserByGitHubIdentity`; no self-registration without IdP | `cmd/smith-api/handlers_auth_github_oauth.go:425` |
| **CC6.1 -- Login Allowlist** | `allowedGitHubLogins` restricts which identities can authenticate; denied attempts audited | `cmd/smith-api/bootstrap_config.go:373`, `handlers_auth_github_oauth.go:411` |
| **CC6.2 -- Access Revocation** | Session deletion via `DELETE /v1/auth/session`; configurable session TTL (default 24h); expired sessions garbage-collected | `cmd/smith-api/handlers_auth_github_oauth.go:511` |
| **CC6.3 -- Role-Based Access** | Automation policy with `allowed_actors` and `allowed_teams` for webhook-triggered automation; operator token for admin API | `internal/source/provider/github_app_automation_policy_store.go` |
| **CC6.6 -- Data Isolation** | Namespace-scoped Kubernetes Job dispatch; per-installation GitHub App tokens; workspace-scoped store operations | `cmd/smith-core/core_dispatch_namespace.go`, GUARDRAILS SIGN #21 |
| **CC6.7 -- Credential Management** | Credentials stored in K8s Secrets managed by Doppler; GitHub App installation tokens (short-lived, ~1hr); no persistent PATs | GUARDRAILS SIGN #6, #19, #21; `docs/architecture/secret-reference-system.md` |
| **CC6.7 -- Secret Rotation** | Doppler provides centralized rotation with audit trail; secret updates propagate to new loops | GUARDRAILS SIGN #19; `docs/architecture/secret-reference-system.md` |
| **CC7.1 -- Audit Logging** | All authentication, configuration, lifecycle, and webhook events produce `AuditRecord` entries in etcd | `internal/source/store/interface.go:27`; `docs/security/audit-trail.md` |
| **CC7.1 -- Operational Logging** | Loop-scoped `JournalEntry` records capture creation, state transitions, commands, and exit codes | `internal/source/model/types.go:68`; `cmd/smith-api/loop_creation.go:300` |
| **CC7.2 -- Audit Integrity** | Audit records stored in etcd with date-partitioned keys; etcd provides CAS consistency guarantees | `internal/source/store/etcd_documents.go:83` |
| **CC7.3 -- Audit Retention** | Smith-daemon retention controller with ConfigMap-driven policy; flatline/cancelled default 48h; synced retained indefinitely | `cmd/smith-daemon/main.go`; GUARDRAILS SIGN #32 |
| **CC7.4 -- Audit Queryability** | `GET /v1/audit`, `GET /v1/audit/stream` (SSE), `GET /v1/loops/{id}/audit`, `GET /v1/loops/{id}/journal` | `cmd/smith-api/bootstrap_servers.go:103-104` |
| **CC8.1 -- Change Management** | ADR-driven architecture decisions (40+ ADRs); GUARDRAILS.md as persistent safety constraints; task contract approval gate | `GUARDRAILS.md`; SIGN #13 |
| **CC8.1 -- Deployment Control** | Helm-only deployment (SIGN #10); all config through Helm values; rollback supported via chart revision | GUARDRAILS SIGN #10; `infra/helm/smith/` |
| **CC8.1 -- Code Review** | GitHub App automation policy enforces review workflows via state labels (`smith:review`, `smith:ready`) | `internal/source/provider/github_app_automation_policy_store.go` |
| **A1.2 -- Encryption in Transit** | Traefik ingress with TLS termination (SIGN #18); API served behind path-based routing | GUARDRAILS SIGN #18 |
| **A1.2 -- Encryption at Rest** | Kubernetes Secrets encrypted at rest (cluster-level etcd encryption); Doppler manages secret material externally | GUARDRAILS SIGN #6 |
| **A1.2 -- Backup and Restore** | Dedicated `smith-backup` service (SIGN #25); S3-compatible backup to Garage/S3; async operation does not block API | `cmd/smith-backup/main.go`; GUARDRAILS SIGN #25 |
| **CC3.1 -- Vulnerability Management** | Trivy CRITICAL scanning in CI pipeline; automated GitHub Issue creation for findings | `.github/workflows/ci.yml:340-395` |
| **CC3.1 -- Dependency Updates** | Go module checksums (`go.sum`); pinned GitHub Actions versions | `go.sum`; `.github/workflows/release.yml` |
| **CC3.2 -- Supply Chain Integrity** | SLSA provenance attestation; SBOM generation (SPDX); Cosign keyless signing on all release artifacts | `.github/workflows/release.yml`; GUARDRAILS SIGN #22 |
| **CC3.2 -- Image Hardening** | Distroless base images (`gcr.io/distroless/static-debian12:nonroot`); non-root execution (UID 65532) | `infra/docker/services.Dockerfile:4-5` |
| **CC3.4 -- Safety Controls** | Max-iteration hard stop (default 25); loop timeout (30min); single-writer locking; completion saga | `internal/cli/replica/main.go:32`; GUARDRAILS SIGN #2, #5 |
| **CC3.4 -- Input Validation** | PRD readiness gate (SIGN #12); task contract approval (SIGN #13); ingress metadata validation (SIGN #3) | GUARDRAILS SIGN #3, #12, #13 |
| **CC3.4 -- Webhook Validation** | HMAC-SHA256 signature verification; delivery ID deduplication; configurable `require_webhook_signature` policy | `cmd/smith-api/github_webhook_security.go` |
| **CC6.8 -- Least Privilege** | GitHub App tokens scoped per-installation; replica pods run non-root on distroless; namespace RBAC isolation | GUARDRAILS SIGN #21; `infra/docker/services.Dockerfile` |

## Evidence Collection

For audit and compliance reviews, the following evidence artifacts are available:

1. **Audit records:** Query via `GET /v1/audit?limit=N` or stream via `GET /v1/audit/stream`.
2. **Journal entries:** Query via `GET /v1/loops/{loop_id}/journal` for loop-level operational history.
3. **Release evidence bundle:** Each release produces `release-evidence-<tag>.tar.gz` containing SBOMs, Cosign signatures, provenance attestations, checksums, and an evidence manifest.
4. **Trivy scan results:** Uploaded as CI artifacts for each image build; CRITICAL findings auto-filed as GitHub Issues.
5. **GUARDRAILS.md:** Version-controlled safety constraints with provenance back to specific ADRs.
6. **Automation policy:** Queryable via `GET /v1/integrations/github-app/automation/policy`; changes produce audit records.
7. **Helm release history:** `helm history smith -n smith-system` shows deployment change log with timestamps and revision numbers.

## Gaps and Recommendations

| Area | Current State | Recommendation |
| --- | --- | --- |
| Dependabot | No `.github/dependabot.yml` detected | Enable Dependabot for Go modules, GitHub Actions, and Docker base images |
| Encryption at rest (app-level) | Relies on cluster-level etcd encryption | Document cluster encryption configuration as a deployment prerequisite |
| Session storage | In-memory session store for OAuth state | Already mitigated by short TTL (10min state, 24h session); persisted auth sessions via `PutAuthSession` |
| Inline credential fallback | Legacy `SMITH_RUNTIME_CREDENTIALS` fallback exists | Scheduled for removal; track in `secret-reference-system.md` known gaps |

## Related Files

- `docs/security/security-overview.md` -- Authentication and authorization details
- `docs/security/threat-model.md` -- Trust boundaries and threat analysis
- `docs/security/audit-trail.md` -- Audit record types and query methods
- `docs/security/supply-chain.md` -- Build and release security
- `GUARDRAILS.md` -- All persistent safety constraints
