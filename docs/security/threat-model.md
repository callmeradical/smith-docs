# Threat Model

This document describes trust boundaries, threat analysis, and safety controls for the smith platform.

## Trust Boundaries

Smith operates with three principal trust domains:

```
+-------------------------------+
|  Operator (Human)             |  Full control: deploy, configure, approve tasks,
|  Trust Level: FULL            |  set guardrails, manage credentials
+-------------------------------+
               |
               v
+-------------------------------+
|  Smith Control Plane          |  API, Core, Daemon: orchestrates loops,
|  Trust Level: PLATFORM        |  manages state, enforces policy
+-------------------------------+
               |
               v
+-------------------------------+
|  Agent (AI in Replica Pod)    |  Executes code within loop constraints,
|  Trust Level: SANDBOXED       |  bounded by guardrails and iteration limits
+-------------------------------+
```

### Operator -> Control Plane

The operator is the root of trust. They deploy smith via Helm (SIGN #10), configure authentication, manage credentials via Doppler (SIGN #19), and set automation policies. Operators approve task contracts before loop execution (SIGN #13).

### Control Plane -> Agent

The control plane dispatches agents into Kubernetes Jobs with scoped credentials. Agents operate under strict constraints defined by GUARDRAILS, project configuration, and automation policy.

## What Agents CAN Do

Within the scope of their assigned loop, agents can:

- **Write code:** Modify files in the cloned repository worktree.
- **Run commands:** Execute build, test, and development commands inside the replica container.
- **Commit and push:** Push code changes to the repository branch. The completion saga (SIGN #5) coordinates git push with state transition.
- **Read project context:** Access the PRD, task contract, and Smithfile that defined the loop.
- **Use configured tools:** Access runtime provider APIs (Claude, Codex, Gemini) through the provider adapter interface (SIGN #4).

## What Agents CANNOT Do

Agents are prevented from:

- **Accessing other projects:** Namespace-scoped Kubernetes RBAC and per-installation GitHub App tokens restrict access to the assigned repository and namespace.
- **Escalating privileges:** Replica pods run as non-root (`65532:65532`) on distroless base images. No shell, no package manager, no privilege escalation path.
- **Bypassing guardrails:** Guardrails are enforced by the control plane before and during loop execution. The replica reads guardrails but cannot modify them. Repository attachment (`buildSmithfileReadFn`) warns and blocks loops when guardrails are absent.
- **Running unbounded:** Max-iteration hard stop enforces a ceiling (default 25 iterations, configurable per project via `MaxIterations`). When `EnforceMaxIterations` is true, the replica terminates after reaching the limit regardless of task completion status.
- **Accessing control plane state directly:** Agents communicate through the smith API; they have no direct access to etcd or the state store.
- **Modifying automation policy:** Only authenticated operators can update automation policies via `PUT /v1/integrations/github-app/automation/policy`.

## Webhook Security

GitHub webhook delivery is protected by multiple layers:

### Signature Verification

`github_webhook_security.go` implements HMAC-SHA256 signature verification:

1. The webhook secret is stored in Doppler and injected as `webhookSecret` in `githubAppConfig`.
2. Incoming webhooks must include an `X-Hub-Signature-256` header.
3. The payload is verified using `crypto/hmac` with constant-time comparison (`hmac.Equal`).
4. Signature verification can be made mandatory via the `require_webhook_signature` automation policy field.

Rejection reasons are enumerated as constants for structured audit logging:
- `duplicate-delivery-id`
- `invalid-signature`
- `invalid-signature-format`
- `missing-delivery-id`
- `missing-signature`
- `signature-secret-not-configured`
- `policy-unavailable`

### Delivery Deduplication

`githubWebhookDeliveryStore` tracks delivery IDs with a configurable TTL (default 24 hours). Duplicate deliveries are rejected before processing.

### Automation Policy Enforcement

The automation policy (`GitHubAppAutomationPolicy`) provides additional webhook-level controls:

- **Allowed actors:** Only listed GitHub usernames can trigger automation.
- **Allowed teams:** Restrict automation triggers to members of specific teams.
- **Allowed issue actions:** Limit which webhook event actions are processed (e.g., only `labeled`).
- **Per-issue cooldown:** Rate limits automation triggers per issue.
- **Max triggers per issue per hour:** Hard cap on automation frequency.
- **Require ready state for run:** Issues must be in a specific label state before triggering a run.

## Max-Iteration Hard Stop

The iteration limit is the primary safety net against runaway agents:

- **Default:** 25 iterations (`defaultLoopMaxIterations` in `internal/cli/replica/main.go`).
- **Project override:** `project.MaxIterations` in project configuration, propagated to loop metadata as `max_iterations`.
- **Enforcement:** When `EnforceMaxIterations` is true (set when project specifies a limit > 0), the replica terminates at the limit. This is a hard stop -- the agent cannot override it.
- **Audit trail:** Iteration count and limit are logged in journal entries at loop start (`loop_max_iterations`, `loop_iteration_guardrail_enforced`).

## Guardrails as the Agent Safety Contract

GUARDRAILS.md defines 32+ persistent safety constraints (SIGNs) that govern the entire system. Key security-relevant SIGNs:

| SIGN | Control | Description |
| --- | --- | --- |
| #2 | Single-writer locking | Prevents concurrent loop state mutation via etcd lease-backed locks |
| #5 | Completion saga | Ensures git push succeeds before loop terminal state, preventing inconsistency |
| #6 | Credential storage | All credentials in K8s Secrets managed by Doppler; never in etcd/ConfigMaps/code |
| #12 | PRD readiness gate | Validates PRD structure before allowing loop creation |
| #13 | Task approval gate | Requires operator approval before loop execution |
| #19 | Doppler secrets | Centralized rotation and audit for all secrets |
| #21 | GitHub App tokens | Short-lived installation tokens only; no PATs |
| #22 | Supply chain | SLSA provenance, SBOM, Cosign signing on all release artifacts |
| #32 | Retention cleanup | ConfigMap-driven journal/audit cleanup in smith-daemon, not API |
| #33 | OIDC auth | Generic OIDC with configurable claim mapping; no provider-specific hardcoding |

Guardrails are checked at repository attachment time. If a repo lacks both a `guardrails` field in its Smithfile and a `GUARDRAILS.md` file, a warning is emitted: "Loops will be blocked until guardrails are present."

## Threat Summary

| Threat | Mitigation |
| --- | --- |
| Compromised agent escapes sandbox | Non-root distroless container, namespace RBAC, no direct state access |
| Runaway agent consumes resources | Max-iteration hard stop, loop timeout (30min default), K8s activeDeadlineSeconds |
| Webhook forgery | HMAC-SHA256 signature verification, delivery deduplication |
| Credential theft | Short-lived tokens, Doppler rotation, no persistent PATs, secret-ref-only injection |
| Cross-tenant access | Namespace-scoped dispatch, per-installation GitHub App tokens |
| Unauthorized loop creation | Task approval gate, PRD readiness validation, OIDC authentication |
| State corruption | Etcd CAS transactions, single-writer locking, lease-backed mutex |
| Supply chain attack | SLSA provenance, SBOM, Cosign signatures, Trivy scanning |

## Related Files

- `cmd/smith-api/github_webhook_security.go` -- Webhook signature validation and delivery deduplication
- `internal/cli/replica/main.go` -- Max-iteration enforcement and loop execution
- `cmd/smith-core/core_dispatch_namespace.go` -- Namespace-scoped Job dispatch
- `infra/docker/services.Dockerfile` -- Distroless base image, non-root user
- `GUARDRAILS.md` -- All safety constraint definitions
