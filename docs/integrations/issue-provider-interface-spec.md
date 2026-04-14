# Issue Provider Interface Spec (v1)

## Purpose

Define the service contract between external issue provider integrations (GitHub first, GitLab/Jira later) and `smith-api` core workflow orchestration.

`smith-api` owns workflow decisions. Provider services own provider ingress, enrichment, and side effects.

Migration rollout controls and rollback combinations are documented in `docs/integrations/issue-provider-migration-runbook.md`.

## Roles

- `smith-api` (core): provider-agnostic reconciliation, policy checks, lifecycle transitions, loop create/reuse decisions.
- Provider service (example: `smith-provider-github`): webhook/manual intake, provider API context expansion, effect execution, and outcome reporting.

## Execution Model

1. Provider service receives external event or manual trigger.
2. Provider service normalizes event into `IssueEventEnvelope` and enriches issue context.
3. Provider service calls `smith-api` reconcile endpoint.
4. `smith-api` returns `IssueDecision` + `IssueEffectIntent[]`.
5. Provider service applies effects to provider API.
6. Provider service reports effect outcome back to `smith-api`.

## GitHub Enrichment Bounds

`smith-provider-github` enriches reconcile envelopes with:

- Primary issue details from GitHub issue API (`/repos/{owner}/{repo}/issues/{number}`)
- In-body references parsed from `#123` and `owner/repo#123` into `context.linked_issues`
- Cross-reference issue events from `/issues/{number}/events` into `context.cross_references`

Boundaries and truncation rules (v1):

- Max `context.linked_issues`: `8`
- Max `context.cross_references`: `8`
- Max `title` length for enriched issue context: `240` characters
- Max `body_markdown` length for enriched issue context: `4000` characters
- Truncated strings are suffixed with `...`

Failure behavior:

- Failure to resolve any linked/cross-referenced issue does not block reconcile.
- Provider includes warning metadata in `context.raw.enrichment_warnings`.
- Provider includes applied bounds and truncation metadata in `context.raw.enrichment_limits` and `context.raw.enrichment_truncated`.

## Canonical Schemas

Canonical v1 schemas are defined in two places and must stay aligned:

- Machine-readable JSON Schema: `docs/integrations/issue-provider-contract-schemas.v1.json`
- Go contract types used by services/tests: `pkg/api/v1/types.go`

Schema coverage includes:

- `/v1/issues/reconcile` request (`IssueEventEnvelope`)
- `/v1/issues/reconcile` response (`IssueReconcileResponse`)
- `/v1/issues/effects/report` request (`IssueEffectsReportRequest`)
- `/v1/issues/effects/report` response (`IssueEffectsReportResponse`)

## Endpoint Contracts

### 1) Reconcile Issue Event

- Method: `POST`
- Path: `/v1/issues/reconcile`
- Auth: service-to-service token (`Authorization: Bearer <token>`)
- Idempotency: required `idempotency_key` in body

Request shape:

```json
{
  "idempotency_key": "github:delivery:2d8b7e9f",
  "provider": "github",
  "workspace_id": "default",
  "event": {
    "provider_event_id": "2d8b7e9f",
    "trigger": "label_applied",
    "action": "request-review",
    "actor": "octocat",
    "occurred_at": "2026-03-28T10:22:00Z"
  },
  "issue": {
    "external_ref": "github:acme/platform#256",
    "repository": "acme/platform",
    "number": 256,
    "title": "PRD: improve loop lifecycle",
    "body_markdown": "# Overview\n...",
    "labels": ["prd", "smith:request-review"],
    "url": "https://github.com/acme/platform/issues/256"
  },
  "context": {
    "linked_issues": [
      {
        "external_ref": "github:acme/platform#257",
        "title": "Related constraint",
        "body_markdown": "..."
      }
    ],
    "cross_references": [
      {
        "external_ref": "github:acme/infra#88",
        "title": "Infra dependency",
        "body_markdown": "..."
      }
    ],
    "raw": {
      "provider_event": "issues.labeled"
    }
  }
}
```

Response shape:

```json
{
  "status": "reconciled",
  "decision": "accepted",
  "reason": "",
  "workflow_action": "request-review",
  "lifecycle_state": "smith:refine",
  "loop": {
    "created": true,
    "loop_id": "smi-ab12c",
    "source_type": "github_issue_review_request"
  },
  "effects": [
    {
      "id": "eff-1",
      "type": "comment.create",
      "target": "issue.primary",
      "payload": {
        "body_markdown": "## Smith Review Feedback\n..."
      }
    },
    {
      "id": "eff-2",
      "type": "labels.replace",
      "target": "issue.primary",
      "payload": {
        "labels": ["prd", "smith:refine"]
      }
    }
  ],
  "audit": {
    "decision_id": "dec-3f8b11",
    "metadata": {
      "issue_provider": "github"
    }
  }
}
```

### 2) Report Effect Outcome

- Method: `POST`
- Path: `/v1/issues/effects/report`
- Auth: service-to-service token

Request shape:

```json
{
  "provider": "github",
  "decision_id": "dec-3f8b11",
  "issue_ref": "github:acme/platform#256",
  "effects": [
    {
      "id": "eff-1",
      "status": "applied",
      "message": "created comment",
      "provider_ref": "issuecomment:919191"
    },
    {
      "id": "eff-2",
      "status": "applied",
      "message": "labels replaced"
    }
  ],
  "reported_at": "2026-03-28T10:22:03Z"
}
```

Response shape:

```json
{
  "status": "recorded"
}
```

## Normalized Action Vocabulary

Provider services map provider-native events to normalized `action` values:

- `review`
- `request-review` (legacy alias `review-request` is accepted and normalized)
- `refine`
- `ready`
- `run`
- `plan`

Core API decides whether an action is valid for the current lifecycle and policy.

## Effect Intent Types (v1)

- `comment.create`
- `issue.update_body`
- `labels.replace`
- `linked_issue.comment.create`

Rules:

- Core emits intents only; provider service executes provider API operations.
- Provider service must execute intents in order.
- Provider service must stop and report failure on first non-retryable effect error.

## Error Semantics

Core reconcile status:

- `reconciled` - action accepted and processed.
- `rejected` - action denied by policy/state guardrails.
- `ignored` - non-actionable event.
- `error` - transient or internal failure.

Provider effect status:

- `applied`
- `failed`
- `skipped`

## Idempotency and Retry

- Provider service must generate deterministic `idempotency_key` for each event dispatch.
- Core must treat duplicate `idempotency_key` as replay and return prior decision.
- Provider service may retry core reconcile and effect report on transport failures.
- Effect execution retries are provider-specific and must be bounded; final status must be reported.

## Security

- Provider webhooks are verified in provider services (not in core API).
- Provider credentials and private keys stay in provider services.
- Core API validates service identity and provider allowlist.

## Observability Requirements

- Every reconcile call must produce a stable `decision_id`.
- Effect reports must attach to `decision_id`.
- Core audit records must include:
  - `issue_provider`
  - `issue_ref`
  - `workflow_action`
  - `decision`
  - `reason`
  - effect summary counts (`applied`, `failed`, `skipped`)

## Compatibility and Versioning

- Contract versioning uses media-type parameter (`application/json;version=1`) or `X-Smith-Issue-Contract-Version` header.
- v1 writers must emit fields that conform to `issue-provider-contract-schemas.v1.json`.
- v1 readers must ignore unknown fields to permit additive changes.
- Breaking changes (required field changes, enum removals, semantic changes to existing fields) require a new version.
- Backward-compatible additive changes (new optional fields, new optional metadata keys) may ship within v1.
