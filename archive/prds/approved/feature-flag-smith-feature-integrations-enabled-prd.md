---
id: prd-ff-smith-feature-integrations-enabled
title: PRD for SMITH_FEATURE_INTEGRATIONS_ENABLED
status: draft
doc_type: prd
source_doc: docs/planning/proposed/feature-flags-roadmap.md
target_branch: document-drafting
owner: lars
---

# Feature Flag PRD: SMITH_FEATURE_INTEGRATIONS_ENABLED

## Overview

`SMITH_FEATURE_INTEGRATIONS_ENABLED` gates the Settings Integrations section so unfinished external-system workflows are hidden by default. This reduces operator confusion and supports safer phased rollout.

This feature is currently gated and under development.

This PRD also defines what the Integrations surface should evolve into, starting with GitHub App connectivity and repository authorization, then expanding to additional external systems.

Connector implementations are intentionally external to the Smith core repository. Integrations should be delivered as separate services (for example `smith-github`, `smith-jira`, `smith-confluence`) behind a stable Smith-managed contract.

## Problem Statement

Smith now has a dedicated Integrations section in Settings, but it is currently a placeholder. Without clear product requirements, this section risks becoming a generic "coming soon" area instead of a reliable operator control surface.

We need:

- A predictable, flag-gated rollout path.
- A clear MVP shape for the first integration (GitHub App).
- A scalable model that can add future integrations (notifications, ticketing, webhooks) without redesigning Settings.
- A clean architecture boundary so vendor-specific connector code does not accrete inside the Smith core codebase.

## Goals

- Keep Integrations section hidden by default.
- Allow controlled visibility in test environments.
- Prevent preview-only integrations UI from appearing in production by accident.
- Define a concrete Integrations MVP centered on GitHub App status, authorization, and repository sync workflows.
- Define an extensible integrations model so additional providers can be added with a consistent UI and API pattern.
- Keep Smith core vendor-agnostic by pushing Jira/Confluence/GitHub connector logic into standalone services.
- Standardize one interaction contract between Smith and all connector services.

## Non-Goals

- Implementing all integration backends in this phase.
- Replacing long-term integration lifecycle management.
- Replacing existing project/provider/secrets flows in Settings.
- Building a full enterprise integration marketplace UI in v1.
- Embedding vendor SDK/client logic directly in Smith core (`smith` repo).

## Feature Flag

- Env var: `SMITH_FEATURE_INTEGRATIONS_ENABLED`
- Runtime config key: `featureIntegrationsEnabled`
- Helm value: `console.featureFlags.integrations`
- Default: `false`

When disabled, Integrations nav and route access are hidden/redirected and no integrations management UI should render.

## Architecture Decision: External Connector Services

Integrations are treated as first-class connector apps that are deployed separately from Smith core.

- Each integration is its own repo and deployment unit (example naming: `smith-github`, `smith-jira`, `smith-confluence`).
- Smith core remains the control plane: feature gating, integration registry/state, secret references, audit events, and UI-facing aggregation APIs.
- Smith Console interacts only with Smith API. Browser clients do not call connector services directly.
- Connector services own vendor-specific auth/API/webhook logic and can evolve independently.
- Connector services may expose MCP tool surfaces for agent workflows, but MCP is optional and not the primary lifecycle control path.

## Proposed Integrations Shape

### UX Model

Integrations should follow the existing Settings interaction philosophy (cards + drawers) with explicit status and safe actions.

- Integrations list shows one card per integration type.
- Card surfaces health and scope at a glance (`Connected`, `Needs Auth`, `Error`, `Last Sync`).
- Primary actions are explicit and safe (`Connect`, `Reconnect`, `Sync`, `Disable`, `View Logs`).
- Details open in a right-side drawer with integration-specific controls and audit context.
- Card state is derived from Smith control-plane aggregation, not direct browser-to-connector calls.

### Data Model (Conceptual)

Each configured integration should expose a normalized record:

- `id` (stable integration identifier, e.g. `github`)
- `name` (operator-facing label)
- `state` (`disabled`, `pending`, `connected`, `error`)
- `auth_mode` (for example `github_app`, `oauth`, `token`, `webhook_secret`)
- `scope` (for example repositories, organizations, channels, projects)
- `last_sync_at`
- `last_error`
- `capabilities` (for example `repo_discovery`, `repo_sync`, `notifications`)
- `service` (connector service identifier)
- `service_version` (connector-reported version for diagnostics)

Required fields for list rendering (`GET /v1/integrations`):

- `id`
- `name`
- `state`
- `capabilities`
- `service`
- `service_version`
- `last_sync_at`
- `last_error`

Optional/vendor-specific fields:

- `auth_mode`
- `scope`

### Integration Catalog (MVP + Near-Term)

| Integration | Primary Operator Value | Likely Auth Model | Initial Scope | Example Service |
| --- | --- | --- | --- | --- |
| GitHub App (MVP) | Repository authorization and Smith git operation hardening | App installation + private key secret ref | Installation status, repository discovery, repository sync | `smith-github` |
| Git webhook source | External trigger into Smith workflows | Shared secret signature verification | Per-project webhook endpoint status + delivery health | `smith-github` (or dedicated webhook adapter) |
| Slack notifications | Loop/task visibility in team chat | Bot token secret ref | Channel routing for status/failure events | `smith-slack` |
| Jira issue sync | Loop and task context tied to issue systems | OAuth/token secret ref | Link tasks/loops to issue keys, optional status updates | `smith-jira` |
| Confluence sync | Publish/read runbooks, handoffs, and summaries | OAuth/token secret ref | Space/page mapping and publish status | `smith-confluence` |

## Functional Requirements

- Integrations section remains fully gated by `SMITH_FEATURE_INTEGRATIONS_ENABLED`.
- When enabled, Integrations renders a typed integration catalog with explicit state badges and actions.
- GitHub is the first production integration target and must expose:
  - installation status,
  - authorized repository visibility,
  - repository sync action and last-sync state.
- Integrations requiring credentials must reference Settings Secrets instead of embedding raw values in UI forms.
- Integration actions (connect/disconnect/sync) should emit auditable action events.
- Integration errors should be surfaced per integration card and in detail drawer diagnostics.
- Smith core must not require vendor SDK dependencies for Jira/Confluence/GitHub behavior.
- Connector service outages must be isolated so one failed integration does not hide healthy integrations.
- Smith-to-connector calls must enforce timeouts/retries and return stable error classes to the UI.
- `GET /v1/integrations` must return a normalized record per registered integration even under partial connector outage.
- A single connector failure must not cause global Integrations API failure or blank-state rendering for healthy connectors.

## GitHub App MVP Definition

GitHub App is the first required integration before general ungating.

Minimum operator-complete flow:

1. Operator opens Integrations and selects GitHub.
2. Operator completes GitHub App connect/install handshake.
3. Smith shows installation status and permission/scope summary.
4. Operator can view authorized repositories from the installation.
5. Operator runs repository sync and sees `last_sync_at` + result status.

MVP proof requirements (non-placeholder evidence):

- `status` returns real installation linkage and permission/scope summary.
- `sync` returns a tracked operation result (`operation_id`, `result`, `finished_at`) persisted in Smith control-plane state.
- Repository sync result includes machine-readable counters (for example discovered/synced/failed counts).

MVP is incomplete if any of these steps are unavailable or only represented as placeholder copy.

## UX Requirements

- Route remains `/settings?section=integrations`.
- Disabled-state deep links redirect to a safe section (`general`).
- Enabled-state view must include:
  - integration card grid/list,
  - clear state badge per integration,
  - an action area with guarded destructive actions.
- Empty and not-configured states must be distinct from failure states.
- "Under development" copy remains visible for integrations without complete workflows.

## API and Contract Direction (Incremental)

No breaking API changes are required to ship the visibility gate. As integrations mature, add explicit Smith control-plane API surfaces in staged increments:

- `GET /v1/integrations`
- `GET /v1/integrations/{id}`
- `POST /v1/integrations/{id}/connect`
- `POST /v1/integrations/{id}/sync`
- `POST /v1/integrations/{id}/disconnect`

Connector services implement a common service-to-service contract consumed by Smith (exact transport may be HTTP or gRPC):

- `connect`
- `status`
- `sync`
- `disconnect`
- `health`

GitHub-specific repository listing/sync details may remain provider-specific until a normalized capability contract is finalized.

### Async Operation Behavior

Integration actions that can take more than interactive latency (`connect`, `sync`, optionally `disconnect`) should run asynchronously.

- Action endpoints should return `202 Accepted` with operation metadata when async.
- Minimum operation fields: `operation_id`, `integration_id`, `action`, `state`, `started_at`, `request_id`.
- Terminal operation states: `succeeded`, `failed`, `timed_out`, `cancelled`.
- Console reads operation progress through Smith control-plane status responses; browser clients do not poll connector services directly.

### Concrete Contract Examples (GitHub)

Example Smith -> connector `connect` request (conceptual):

```json
{
  "integration_id": "github",
  "actor": {
    "operator_id": "lars",
    "session_id": "sess_123"
  },
  "request_id": "req_abc123",
  "secret_refs": {
    "app_private_key": "secret:github-app-private-key"
  },
  "desired_scope": {
    "organizations": ["acme"],
    "repositories": ["acme/api", "acme/console"]
  }
}
```

Example normalized `status` response projected by Smith:

```json
{
  "id": "github",
  "name": "GitHub",
  "state": "connected",
  "auth_mode": "github_app",
  "scope": {
    "organizations": ["acme"],
    "repositories": ["acme/api", "acme/console"]
  },
  "capabilities": ["repo_discovery", "repo_sync"],
  "last_sync_at": "2026-03-23T12:30:00Z",
  "last_error": null,
  "service": "smith-github",
  "service_version": "0.1.0"
}
```

## Connector Service Contract (In-PRD v1)

This section defines the required contract shape for standalone integration services (for example `smith-github`, `smith-jira`, `smith-confluence`) so implementation can proceed without creating a separate spec.

### Ownership Model

- Smith control plane owns:
  - integration registry and state projection exposed to Console,
  - feature gating and route visibility,
  - secret reference resolution,
  - audit event emission,
  - aggregation and normalization of connector responses.
- Connector service owns:
  - vendor OAuth/App/token flows,
  - vendor API/webhook interaction,
  - integration-specific sync and reconciliation logic,
  - health/status reporting to Smith.

### Smith -> Connector Required Operations

All connectors must implement these logical operations (transport can be HTTP or gRPC):

- `connect`
- `status`
- `sync`
- `disconnect`
- `health`

### Required Request Context

Each Smith->connector call must include:

- `integration_id` (for example `github`, `jira`, `confluence`)
- `project_id` (optional for global integrations, required for project-scoped flows)
- `actor` (`operator_id`, optional `session_id`)
- `request_id` (trace correlation)
- `secret_refs` (reference identifiers only; no plaintext in API/UI)

### Canonical Connector Response Shape

Connector responses should normalize to this envelope before Smith projects state to Console:

```json
{
  "id": "github",
  "name": "GitHub",
  "state": "connected",
  "auth_mode": "github_app",
  "scope": {
    "repositories": ["org/repo-a", "org/repo-b"]
  },
  "capabilities": ["repo_discovery", "repo_sync"],
  "last_sync_at": "2026-03-23T12:30:00Z",
  "last_error": null,
  "service": "smith-github",
  "service_version": "0.1.0"
}
```

### Smith Control-Plane API (Console-Facing)

Console continues to call Smith APIs only:

- `GET /v1/integrations`
- `GET /v1/integrations/{id}`
- `POST /v1/integrations/{id}/connect`
- `POST /v1/integrations/{id}/sync`
- `POST /v1/integrations/{id}/disconnect`

Smith maps these endpoints to connector operations and returns normalized records.

### Error Classes (Stable)

Smith must translate connector failures to stable classes so UI behavior remains consistent across integrations:

- `auth_failed`
- `secret_missing`
- `secret_unreadable`
- `scope_denied`
- `sync_failed`
- `connector_unavailable`
- `timeout`

Each error class should include operator-facing message text and machine-readable code.

Error mapping rule:

- Connector/native transport errors (including upstream `5xx`) must be translated by Smith to one of the stable error classes before reaching Console.
- UI behavior must branch on stable `error_code`, not raw HTTP status text.

Required operator message for `secret_unreadable`:

- "Credential reference exists but Smith cannot read it in this environment. Check secret permissions and namespace bindings."

### Timeout, Retry, and Isolation Defaults

- Default connector call timeout: 10s for `status`/`health`, 30s for `connect`/`sync`/`disconnect`.
- Retries: up to 2 retries with jitter for transient transport failures.
- Isolation: one connector failure cannot fail `GET /v1/integrations` globally; failed connectors return degraded records while healthy connectors still render.

### Audit Requirements

At minimum, Smith emits audit events for:

- `integration-connect`
- `integration-sync`
- `integration-disconnect`
- `integration-error`

Required event fields:

- `timestamp`
- `request_id`
- `integration_id`
- `service`
- `actor`
- `action`
- `result` (`success`/`failure`)
- `error_code` (when failure)
- `payload_digest` (hash/reference, not raw secrets)

### GitHub App MVP Contract Minimum

For MVP readiness, `smith-github` must support:

- `connect` returning installation linkage state,
- `status` returning installation ID visibility and permission/scope summary,
- `sync` returning repository discovery/sync result,
- `disconnect` revoking Smith-side linkage state.

If any operation is stubbed/placeholder-only, GitHub App MVP is not considered complete for ungating.

## Secrets and Credential Handling

- Integrations use secret references managed in Smith Settings Secrets.
- Connector services do not receive plaintext credentials from browser clients.
- Smith resolves secret references server-side and passes only required runtime credential material over authenticated service channels.
- API/UI responses must never include plaintext secret values.

## Quality Gates

- go test ./...
- npm --prefix frontend run check
- helm lint helm/smith

## User Stories

### US-001: Integrations section visibility follows runtime flag

As an operator, I want Integrations visible only when enabled so settings navigation matches deployment readiness.

#### Acceptance Criteria

- With `SMITH_FEATURE_INTEGRATIONS_ENABLED=false`, Integrations section is absent from Settings navigation.
- With `SMITH_FEATURE_INTEGRATIONS_ENABLED=true`, Integrations section appears in Settings navigation.
- Deep-linking to `?section=integrations` while disabled redirects to a safe section.
- Negative path: cached browser state cannot force Integrations rendering when the flag is disabled.

### US-002: Integrations landing state is meaningful when enabled

As an operator, I want Integrations to show concrete connection states and next actions so enabling the flag reveals actionable workflows rather than placeholder-only content.

#### Depends On

- US-001

#### Acceptance Criteria

- Enabled Integrations view renders integration cards with explicit state (`Connected`, `Needs Auth`, `Error`, `Disabled`).
- GitHub integration card includes installation status and repository sync action affordance.
- Integrations with missing credentials display an explicit secret-reference requirement.
- Negative path: integration API failures show per-card actionable errors and do not crash the page.
- Negative path: one connector failure does not hide healthy integration cards.

### US-003: Documentation explains rollout value and guardrails

As a platform owner, I want documentation that explains the purpose of the Integrations gate so teams can enable it safely.

#### Depends On

- US-001
- US-002

#### Acceptance Criteria

- Docs pages that mention Integrations include a visible "gated and under development" notice.
- Docs include exact controls (`console.featureFlags.integrations`, `SMITH_FEATURE_INTEGRATIONS_ENABLED`) and disabled-by-default behavior.
- Value statement is explicit: this flag prevents exposing incomplete integrations workflows to operators.
- Negative path: docs state that Integrations is unavailable when the flag is disabled.

### US-004: GitHub-first integration workflow aligns with auth strategy

As a platform owner, I want Integrations to align with GitHub App onboarding direction so repository authorization moves away from PAT-first assumptions.

#### Depends On

- US-002

#### Acceptance Criteria

- Integrations requirements explicitly call out GitHub App installation status and repository authorization as first-class workflows.
- PRD references Settings Secrets for private key/token reference handling rather than plaintext secret exposure.
- Integration flow language is consistent with approved GitHub authentication direction.
- Negative path: documentation states PAT-first management is transitional and should not be presented as the long-term default in Integrations UX.

### US-005: External connector architecture preserves Smith core boundaries

As a platform owner, I want each integration delivered as a standalone connector service so Smith core remains vendor-agnostic and easier to maintain.

#### Depends On

- US-002

#### Acceptance Criteria

- Integration implementations are delivered from separate repos/services (for example `smith-jira`, `smith-confluence`) and not as vendor SDK code in Smith core.
- Smith exposes one stable control-plane contract regardless of integration vendor.
- Connector failures are isolated and do not break Integrations rendering for healthy connectors.
- Negative path: an unavailable connector service yields an integration-scoped error state, not a global Integrations page failure.

### US-006: Connector contract is explicit and implementation-ready

As a platform engineer, I want one in-PRD connector contract so new integrations can be built in separate repos without ambiguous Smith coupling.

#### Depends On

- US-005

#### Acceptance Criteria

- PRD includes required connector operations (`connect`, `status`, `sync`, `disconnect`, `health`) and response normalization rules.
- PRD defines stable error classes and timeout/retry/isolation expectations.
- PRD defines mandatory audit fields for integration actions.
- Negative path: connector implementations that do not satisfy the required contract are not eligible for production enablement.

### US-007: Feature-flag removal is gated by objective readiness

As a release owner, I want objective ungating criteria so `SMITH_FEATURE_INTEGRATIONS_ENABLED` is removed only after repeatable production readiness is proven.

#### Depends On

- US-004
- US-005
- US-006

#### Acceptance Criteria

- GitHub App MVP flow is fully operational (`connect`, `status`, repository visibility, `sync`) with non-placeholder evidence.
- Partial-failure behavior is validated: a failed connector does not break healthy integrations rendering.
- Stable error mapping and audit events are validated in test environments.
- At least one additional connector service (`smith-jira` or `smith-confluence`) follows the same contract and deployment pattern.
- Negative path: if these criteria are not met, broad Integrations ungating is blocked.

## Rollout and Observability

- Keep flag disabled by default in base values.
- Enable first in local/dev/test environments.
- Track section usage and integration action outcomes (`connect`, `sync`, `disconnect`) by status.
- Track top failure classes (auth failure, secret missing, sync failure, permission denied).
- Track per-connector service health, latency, and timeout/error rates.
- Treat GitHub App MVP completion as a prerequisite for removing the broad Integrations gate.
- Promote to broader environments only after GitHub-first workflow reliability and operator documentation are validated.

## Feature Flag Removal Criteria

`SMITH_FEATURE_INTEGRATIONS_ENABLED` can be removed only when all criteria are met:

- GitHub App MVP passes end-to-end acceptance in non-prod and staging.
- Connector contract and error taxonomy are implemented consistently.
- `GET /v1/integrations` partial-failure semantics are verified under connector outage simulation.
- Required audit events are present and queryable for all integration actions.
- Documentation includes operator runbook for connect/sync/failure recovery.

Rollback/disable triggers after broader enablement:

- Sustained connector error rate above agreed SLO in production-like environments.
- Repeated unresolved `secret_unreadable` or `connector_unavailable` incidents.
- Inability to recover from connector outage without manual data repair.

## Repository Guardrails (No Vendor SDK Creep)

To preserve the external-service boundary:

- Smith core repo must not add direct Jira/Confluence/GitHub vendor SDK dependencies for integration execution paths.
- Integration behavior in Smith core is limited to contract clients, normalization, routing, and audit.
- CI policy should fail changes that add prohibited vendor SDK imports in Smith core integration-control code paths.
