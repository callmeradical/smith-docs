# Git-Centric Workflow Operator Runbook

This runbook is for operators rolling out Requirements as Issues (RaI) with GitHub label-driven workflows.

It documents:

- Required project contract fields for tenant dispatch and auth.
- GitHub webhook setup and expected event handling.
- Label lifecycle behavior from `smith:review` through `smith:in-progress`.
- Failure handling for missing namespace, invalid installation metadata, and iteration-limit stops.
- Required local verification commands before rollout.

## Why This Exists

RaI behavior is intentionally deterministic and tested end-to-end:

- Project metadata carries dispatch/auth/guardrail values into loop metadata.
- GitHub issue label reconciliation enforces lifecycle ordering and idempotency.
- Core dispatch fails closed when tenant namespace/auth metadata is invalid.
- Replica emits explicit terminal reasons for iteration guardrails.

Implementation references:

- `cmd/smith-api/handlers_ingress_external.go`
- `cmd/smith-core/core_dispatch_namespace.go`
- `cmd/smith-core/core_execution_image.go`
- `internal/cli/replica/main.go`
- `cmd/smith-api/webhook_test.go`
- `cmd/smith-core/core_dispatch_namespace_test.go`
- `internal/cli/replica/main_test.go`

## Required Project Contract

Create or update projects via `POST /v1/projects` or `PUT /v1/projects/{id}`.

Required fields for Git-centric RaI operations:

- `id`
- `name`
- `repo_url` (maps webhook repository to project)
- `target_namespace` (required for tenant dispatch; empty is rejected)
- `github_app_id` (required when using GitHub App token minting)
- `github_installation_id` (required when using GitHub App token minting)
- `max_iterations` (>= 0; `0` means unbounded iterations)

Example:

```json
{
  "id": "proj-platform",
  "name": "Platform",
  "repo_url": "https://github.com/acme/platform",
  "target_namespace": "dev-platform",
  "github_app_id": "12345",
  "github_installation_id": "67890",
  "max_iterations": 8
}
```

Validation behavior:

- Empty `target_namespace` returns `400` with `target_namespace must not be empty`.
- Negative `max_iterations` returns `400` with `max_iterations must be greater than or equal to 0`.

## GitHub Webhook Setup

Configure your GitHub App or repository webhook:

- URL: `https://<smith-api-host>/v1/webhooks/github/issues`
- Event type: `Issues`
- Content type: `application/json`
- Actions used by reconciler:
  - `opened`, `reopened` (create loop from issue body)
  - `labeled` (label-driven lifecycle reconciliation)

Replay/testing endpoint for deterministic local/operator validation:

- `POST /v1/ingress/github/issues`

Notes:

- Non-`issues` events are ignored.
- Unknown labels are ignored with audit reason `unknown-label`.
- Unmapped repositories are ignored with audit reason `project-not-mapped`.

## Expected Label Lifecycle Behavior

Tracked labels and actions:

- `smith:review` -> action `review` (no loop creation)
- `smith:refine` -> action `refine` (no loop creation)
- `smith:ready` -> action `ready` (loop dispatch path)
- `smith:in-progress` -> lifecycle state for active work

Lifecycle contract:

- Allowed progression: `review` -> `refine` -> `ready` -> `in-progress`
- `smith:ready` transitions effective lifecycle state to `smith:in-progress`
- Reconciler returns `labels_to_add`/`labels_to_remove` to clear stale transition labels
- Duplicate `smith:ready` deliveries are idempotent (same `loop_id`, second delivery `created=false`)
- Invalid transitions return `409` with `status=rejected` and explicit `reason`

## Start-To-Finish Example

Issue `#42` in `acme/platform`:

1. Add `smith:review`
- Response: `status=reconciled`, `action=review`, `lifecycle_state=smith:review`, `created=false`

2. Add `smith:refine`
- Response: `status=reconciled`, `action=refine`, `lifecycle_state=smith:refine`, `created=false`
- `labels_to_remove` includes `smith:review`

3. Add `smith:ready`
- Response: `status=created|exists`, `action=ready`, `lifecycle_state=smith:in-progress`
- `labels_to_add` includes `smith:in-progress`
- `labels_to_remove` includes `smith:review`, `smith:refine`, `smith:ready`
- `loop_id` is returned

4. Core dispatch
- Loop enters `running` if dispatch succeeds in `target_namespace`
- If dispatch/auth fails, loop transitions to `flatline` with explicit reason (see troubleshooting)

## Pre-Rollout Local Verification (Required)

Run these before rolling RaI changes:

```bash
go test ./...
npm --prefix frontend run check
npm --prefix frontend run build
```

If frontend dependencies are not present, run:

```bash
npm --prefix frontend install
```

## Troubleshooting

### Missing Namespace (`target_namespace`)

Symptoms:

- Core dispatch fails; loop becomes `flatline`.
- Loop reason is `replica-job-dispatch-target-failed`.
- Dispatch diagnostics include `dispatch_namespace_reason=missing-target-namespace`.

Root cause:

- Project metadata did not provide `target_namespace` for tenant dispatch.

Fix:

1. Update project with valid `target_namespace`.
2. Re-trigger with a valid lifecycle path (`smith:review` -> `smith:refine` -> `smith:ready`).

### Invalid GitHub Installation Metadata

Symptoms:

- Core fails before worker job creation.
- Error text includes: `github app auth metadata requires both github_app_id and github_installation_id`.
- Loop reason is `replica-job-create-failed`.

Root cause:

- Only one of `github_app_id` or `github_installation_id` was present in project/loop metadata.

Fix:

1. Ensure both project fields are set: `github_app_id` and `github_installation_id`.
2. Confirm GitHub App private key secret env wiring in core:
   - `SMITH_GITHUB_APP_PRIVATE_KEY_SECRET_NAME`
   - `SMITH_GITHUB_APP_PRIVATE_KEY_SECRET_KEY`
3. Re-run label flow from `smith:ready`.

### Iteration-Limit Stop

Symptoms:

- Loop terminates to `flatline` with reason `iteration_limit_reached`.
- Audit action: `loop-iteration-limit-reached`.
- Journal message: `loop terminated after reaching configured max iterations`.

Root cause:

- Project `max_iterations` guardrail was reached during replica execution.

Fix:

1. Review whether current iteration cap is intentionally strict.
2. If needed, update project `max_iterations` to a higher safe value, or set `0` for unbounded retries.
3. Re-trigger from `smith:ready` after updating expectations/guards.

## Operator Rollout Checklist

1. Project contract fields set for each onboarded repository.
2. GitHub webhook points at `/v1/webhooks/github/issues` with `Issues` events.
3. Local verification gates passed:
   - `go test ./...`
   - `npm --prefix frontend run check`
   - `npm --prefix frontend run build`
4. First issue exercised end-to-end through `smith:review` -> `smith:in-progress`.
5. Troubleshooting playbook validated for:
   - missing namespace
   - invalid app/install metadata
   - iteration-limit termination
