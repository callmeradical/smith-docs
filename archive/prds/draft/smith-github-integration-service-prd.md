---
id: smith-github-integration-service-prd
title: Smith GitHub Integration Service PRD
status: draft
doc_type: prd
source_doc: docs/planning/approved/smith-github-authentication.md
target_branch: smith-github/main
owner: lars
---

# Smith GitHub Integration Service PRD

## Overview

`smith-github` is a standalone integration service that provides GitHub App connectivity for Smith without adding vendor-specific logic to the Smith core repository.

This service is the first production connector in the Integrations architecture and is the reference implementation for future services such as `smith-jira` and `smith-confluence`.

`smith-github` is consumed by Smith control-plane integration APIs and is not called directly by browser clients.

## Repository Placement

This PRD is intended to be the canonical design document in the `smith-github` repository.

- Canonical location: `smith-github/docs/prds/draft/smith-github-integration-service-prd.md`
- Current file in `smith` is a planning/handoff copy used to align cross-repo architecture.
- Ongoing implementation updates should be made in `smith-github` and reflected back here only when needed for cross-repo traceability.

## Problem Statement

Smith needs reliable GitHub integration (installation auth, repository authorization, repository sync) but should remain focused on execution orchestration, loops, and runtime control plane concerns.

Embedding GitHub SDK logic in core creates coupling, increases blast radius, and makes future non-GitHub integrations harder to standardize.

## Goals

- Deliver GitHub App integration as a separate service and repository (`smith-github`).
- Implement the required connector contract (`connect`, `status`, `sync`, `disconnect`, `health`).
- Support operator-complete GitHub workflow: connect/install -> status/scope -> repository visibility -> sync result.
- Use secret references from Smith; never expose plaintext credentials in UI/API responses.
- Provide stable error mapping and auditable action outcomes.

## Non-Goals

- Implementing Jira/Confluence in this service.
- Building a generic connector runtime that runs all vendors in one process.
- Replacing Smith control-plane ownership of integration registry, feature gating, and UI aggregation.
- Implementing full webhook automation matrix in v1.

## Service Boundaries

### Smith Core Owns

- Integrations feature flag gating and route visibility.
- Console-facing APIs (`/v1/integrations*`) and normalized response projection.
- Secret reference management and access policy.
- Audit event persistence and cross-integration observability.

### `smith-github` Owns

- GitHub App connect/install flow handling.
- Installation status and permission/scope retrieval.
- Authorized repository discovery and sync logic.
- GitHub-specific error classification details before Smith normalization.

## Deployment and Repository Model

- Separate source repo: `smith-github`.
- Separate container image and Helm deployment.
- Service-to-service authenticated calls from Smith API/control-plane components.
- Optional independent persistence for sync cursors/state (implementation choice).

## Required Contract (Smith <-> `smith-github`)

Transport may be HTTP or gRPC, but logical operations are fixed:

- `connect`
- `status`
- `sync`
- `disconnect`
- `health`

### Required Request Context

- `integration_id` = `github`
- `actor` (`operator_id`, optional `session_id`)
- `request_id` (trace/correlation)
- `project_id` (optional or required by action scope)
- `secret_refs` (identifier references only)

### Canonical State Model

- `disabled`
- `pending`
- `connected`
- `error`

### Minimum Normalized Response Fields

- `id`
- `name`
- `state`
- `capabilities`
- `service`
- `service_version`
- `last_sync_at`
- `last_error`

Optional fields:

- `auth_mode`
- `scope`

## Functional Requirements

- `connect` establishes/links GitHub App installation context for Smith.
- `status` returns installation linkage and permission/scope summary.
- `sync` returns repository discovery/sync results with machine-readable counters.
- `disconnect` removes Smith-side linkage and returns resulting state.
- `health` reports connector availability and dependency status.
- Long-running operations (`connect`, `sync`, optional `disconnect`) support async execution and operation tracking.

## Error Semantics

`smith-github` may emit internal/vendor-specific failures, but Smith-facing outcomes must map to stable classes:

- `auth_failed`
- `secret_missing`
- `secret_unreadable`
- `scope_denied`
- `sync_failed`
- `connector_unavailable`
- `timeout`

## Security and Secrets

- Private keys/tokens are referenced via Smith secret refs.
- Browser clients never receive connector credentials.
- API responses must never include plaintext secret values.
- Service auth between Smith and `smith-github` must be enforced (mTLS/token-based auth acceptable).

## Observability and Audit

Minimum emitted audit actions (through Smith control-plane):

- `integration-connect`
- `integration-sync`
- `integration-disconnect`
- `integration-error`

Required fields:

- `timestamp`
- `request_id`
- `integration_id`
- `service`
- `actor`
- `action`
- `result`
- `error_code` (when failure)
- `payload_digest` (hash/reference only)

Operational telemetry:

- per-operation latency
- error rate by error class
- timeout count
- connector health uptime

## User Stories

### US-001: Deployable standalone GitHub connector

As a platform engineer, I want GitHub integration deployed as a separate service so Smith core remains vendor-agnostic.

#### Acceptance Criteria

- `smith-github` is built and deployed independently from Smith core.
- Smith core does not import GitHub vendor SDKs for integration execution paths.
- Negative path: if service is unavailable, Smith marks GitHub integration degraded without failing all integrations.

### US-002: GitHub connect/install workflow

As an operator, I want to connect Smith to GitHub App so repository access can be authorized without PAT-first setup.

#### Acceptance Criteria

- Connect action returns operation result (`operation_id`, state, result).
- Installation linkage is persisted and visible via status.
- Negative path: invalid app credentials return stable `auth_failed` or `secret_unreadable` mapping.

### US-003: Installation status and scope visibility

As an operator, I want to view installation status and scope so I can confirm what Smith can access.

#### Acceptance Criteria

- Status returns installation linkage and permission/scope summary.
- Scope information is normalized for Smith UI rendering.
- Negative path: permission/scope denial maps to `scope_denied` and shows actionable operator guidance.

### US-004: Repository sync with machine-readable outcomes

As an operator, I want repository sync to return clear results so I can trust GitHub onboarding state.

#### Acceptance Criteria

- Sync returns discovered/synced/failed counters.
- `last_sync_at` and final operation result are persisted for status rendering.
- Negative path: timeout yields `timeout` terminal state and does not leave integration in ambiguous status.

### US-005: Contract parity for future connector services

As a platform owner, I want `smith-github` to set the contract standard so `smith-jira` and `smith-confluence` can implement the same interface predictably.

#### Acceptance Criteria

- `smith-github` implements all required contract operations.
- Contract compatibility tests validate operation presence and response shape.
- Negative path: contract-breaking changes fail CI for `smith-github` before deployment.

## Non-Functional Requirements

- Connector operations return deterministic status envelopes.
- Partial failures are isolated; one operation failure does not corrupt connector state projection.
- Retries with jitter for transient transport failures.
- Timeouts enforced consistently (status/health shorter than sync/connect).

## Rollout Plan

1. Local/dev: deploy `smith-github` with mocked GitHub dependencies and contract tests.
2. Test/staging: validate real GitHub App connect/status/sync flow and outage handling.
3. Production enablement: gated by Integrations PRD criteria and stable SLO trends.

## Quality Gates

- Contract tests for all required operations.
- Unit tests for auth, sync, error mapping, and normalization.
- Integration tests against GitHub App sandbox/test org.
- Security checks for secret handling and service auth.

## Dependencies

- In `smith` repo: `docs/prds/draft/feature-flag-smith-feature-integrations-enabled-prd.md`
- In `smith` repo: `docs/prds/approved/smith_github_auth_prd.md`

When moved to `smith-github`, these should be linked as upstream references and synced periodically.

## Open Questions

- Which transport is preferred for v1 Smith->connector calls (HTTP vs gRPC)?
- Should repository sync be global, project-scoped, or both in v1?
- Do we store sync cursors in Smith, in `smith-github`, or both?
