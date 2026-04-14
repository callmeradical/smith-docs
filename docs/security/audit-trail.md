# Audit Trail

This document describes what actions smith audits, how audit records are structured, and how to query them.

## Record Types

Smith maintains two complementary record types for observability and compliance.

### Audit Records

Persisted via `AppendAudit` in etcd with date-partitioned keys. Defined in `internal/source/store/interface.go`:

```go
type AuditRecord struct {
    EventID       string
    Timestamp     time.Time
    Actor         string            // who performed the action
    Action        string            // what was done
    TargetLoopID  string            // affected loop (if applicable)
    Reason        string            // why (optional)
    CorrelationID string            // cross-request correlation
    Metadata      map[string]string // structured context
    SchemaVersion string
}
```

Audit records capture operator and system actions: authentication events, configuration changes, credential operations, and lifecycle mutations.

### Journal Entries

Persisted via `AppendJournal` in etcd. Defined in `internal/source/model/types.go`:

```go
type JournalEntry struct {
    LoopID        string
    Sequence      int64
    Timestamp     time.Time
    Phase         string            // ingress, core, runtime, etc.
    Level         string            // info, warn, error
    ActorType     string            // api, core, replica, daemon
    ActorID       string
    Message       string
    Command       string            // command executed (optional)
    ExitCode      *int              // command result (optional)
    Metadata      map[string]string
    CorrelationID string
    SchemaVersion string
}
```

Journal entries track loop-scoped operational events: creation, state transitions, command execution, and runtime decisions.

## Audited Actions

The following actions produce audit records, organized by category.

### Authentication

| Action | Actor | When |
| --- | --- | --- |
| `github-oauth-sign-in` | GitHub login | Successful OAuth sign-in |
| `github-oauth-sign-in-failed` | `github-oauth` | Failed sign-in (code exchange, user lookup, session persist) |
| `github-oauth-sign-in-denied` | GitHub login | User not in allowlist |
| `github-oauth-sign-out` | GitHub login | User signs out |
| `local-sign-in` | username | Successful local credential sign-in |
| `local-sign-in-failed` | `local-auth` | Failed local sign-in |
| `token-exchange-sign-in` | GitHub login | Successful token exchange |
| `token-exchange-sign-in-failed` | `token-exchange` | Failed token exchange |

### GitHub App Installation

| Action | Actor | When |
| --- | --- | --- |
| `github-app-installation-connected` | GitHub login | App installation connected via OAuth callback |
| `github-app-installation-connected-manual` | operator | App installation connected via manual flow |
| `github-app-installation-disconnected` | operator | App installation removed |
| `refresh-github-app-installation-repositories` | operator | Repository list refreshed |

### Loop Lifecycle

| Action | Actor | When |
| --- | --- | --- |
| `delete-loop` | operator | Loop deleted via API |
| `operator-intervention` | operator | Operator sends message/instruction to running loop |
| `autofix-loop` | operator | Autofix triggered on a failed loop |
| `attach-terminal` | operator | Terminal session attached to loop |
| `detach-terminal` | operator | Terminal session detached |
| `terminal-command` | operator | Command sent to loop terminal |
| `terminal-command-rejected` | operator | Terminal command blocked (various reasons) |

### Webhook and Automation

| Action | Actor | When |
| --- | --- | --- |
| `github-issue-comment-run` | GitHub user | Issue comment triggers a loop run |
| `cancel` | system | Loop cancellation |
| `github-issue-review-request-reconciled` | system | Review request reconciled |
| `update-github-app-automation-policy` | operator | Automation policy updated |
| `labeled` | GitHub user | Issue labeled with automation trigger |

### Project and Configuration

| Action | Actor | When |
| --- | --- | --- |
| `create-project` | operator | New project created |
| `update-project` | operator | Project configuration updated |
| `delete-project` | operator | Project deleted |
| `update-secret` | operator | Secret reference updated |
| `delete-secret` | operator | Secret reference deleted |
| `create-provider-profile` | operator | Provider profile created |
| `update-provider-profile` | operator | Provider profile updated |
| `delete-provider-profile` | operator | Provider profile deleted |
| `onboarding-save-repository` | operator | Repository saved during onboarding |
| `onboarding-validate-github-app` | operator | GitHub App validated during onboarding |

### Task Management

| Action | Actor | When |
| --- | --- | --- |
| `create-task` | operator | Task contract created |
| `approve-task` | operator | Task contract approved |
| `patch-task` | operator | Task contract modified |
| `sync-task-status` | system | Task status synchronized with loop state |

### Daemon Cleanup

Audit records from `cmd/smith-daemon/main.go` during retention cleanup:

| Action | Actor | When |
| --- | --- | --- |
| Cleanup start/completion | `smith-daemon` | Each cleanup cycle |
| Loop deletion | `smith-daemon` | Individual loop purged by retention policy |

### Replica Runtime

| Action | Actor | When |
| --- | --- | --- |
| Loop completion audit | `smith-replica` | Loop reaches terminal state |

## Journal Entries

Journal entries are appended at key lifecycle moments:

- **Loop creation** (`loop_creation.go`): Records source type, source ref, environment mode, skill mount counts, and writable override audits.
- **Task binding** (`loop_creation.go`): Warns if task contract status update fails.
- **State transitions** (`core_state_intent.go`): Records dispatch namespace, execution image, provider, and any dispatch failures.
- **Watchdog events** (`core_watchdog.go`): Records when the watchdog detects missing Jobs for running loops.
- **Task reconciliation** (`reconcile_tasks.go`): Records task status transitions driven by loop state changes.
- **Operator intervention** (`handlers_loops_lifecycle.go`): Records operator messages sent to running loops.
- **Observability annotations** (`handlers_loops_observability.go`): Records when operators annotate loops.

## Querying Audit Records

### Via API

**List audit records for a loop:**
```
GET /v1/loops/{loop_id}/audit?limit=100
```

**List global audit records:**
```
GET /v1/audit?loop_id=<optional>&limit=100
```

**Stream audit records (SSE):**
```
GET /v1/audit/stream
```

### Via Loop Detail

**List journal entries for a loop:**
```
GET /v1/loops/{loop_id}/journal?limit=100
```

**Stream journal entries (SSE):**
```
GET /v1/loops/{loop_id}/journal/stream
```

## Audit Metadata

The `githubAppService` enriches audit records with request-scoped metadata via `auditMetadataFn` and resolves the default actor from the request context via `defaultActorFn`. This ensures audit records include the authenticated user identity and request context even when the action is performed by a system component.

## Journal Retention Policy

Journal and audit cleanup is managed by `smith-daemon` (GUARDRAILS SIGN #32):

- **Execution:** Runs as a background controller in `smith-daemon`, not in the API server.
- **Policy source:** ConfigMap-driven (`cleanupPolicyFile` with YAML structure).
- **Retention periods** (defaults):
  - Flatlined loops: 48 hours (`defaultRetentionFlatline`)
  - Cancelled loops: 48 hours (`defaultRetentionCancelled`)
  - Synced loops: 0 (retained indefinitely by default) (`defaultRetentionSynced`)
- **Cleanup interval:** Every 10 minutes (`defaultCleanupInterval`).
- **Safety controls:** Configurable max deletes per cycle (default 200), dry-run mode, and dedicated cleanup actor for audit trail.
- **Cleanup timeout:** 30 seconds per cycle to prevent blocking.

All cleanup operations themselves produce audit records, creating a complete chain of custody.

## Related Files

- `internal/source/store/interface.go` -- `AuditRecord` type and `AppendAudit` interface
- `internal/source/model/types.go` -- `JournalEntry` type
- `internal/source/store/etcd_documents.go` -- Etcd persistence for audit records
- `cmd/smith-api/handlers_admin.go` -- Audit and journal list API handlers
- `cmd/smith-api/handlers_loops_observability.go` -- Loop-scoped journal and audit endpoints
- `cmd/smith-api/handlers_streams.go` -- SSE streaming for audit records
- `cmd/smith-daemon/main.go` -- Retention cleanup controller
