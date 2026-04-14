---
id: smith-provider-auth-modes-secret-ref-runtime-prd
title: Smith Provider Auth Modes and Secret-Ref Runtime PRD
status: draft
doc_type: prd
source_doc: docs/planning/approved/smith-provider-auth-modes-secret-ref-runtime.md
target_branch: document-drafting
owner: lars
---

# Smith Provider Auth Modes and Secret-Ref Runtime PRD

## 1. Executive Summary

- Problem Statement: Smith credential setup is currently split across scripts, env vars, and provider-specific conventions, which risks leaking interactive auth behavior into headless replica execution.
- Proposed Solution: Introduce a control-plane-owned provider auth model where Console and API handle credential onboarding (API key or OAuth subscription), persist secret-backed refs, and replicas consume only projected runtime artifacts.
- Success Criteria:
  - 100% of replica jobs start without interactive auth prompts (browser, device code, keychain).
  - <= 1% loop dispatch failures are caused by credential projection or missing refs after rollout.
  - >= 95% OAuth refresh attempts complete successfully over a rolling 7-day window.
  - p95 provider credential connect time in Console is <= 5 minutes (start to connected state).
  - 0 plaintext credential values appear in API responses, logs, or audit payloads.

## 2. User Experience and Functionality

### User Personas

- Platform Operator: configures provider credentials and needs a reliable, guided setup flow.
- Platform Owner: needs headless runtime reliability and predictable failure behavior.
- Security/Compliance Owner: requires secret hygiene, auditability, and least-exposure credential handling.

### User Stories

#### US-001: Operator can choose provider auth method

As an operator, I want to choose API key or OAuth subscription mode so I can use the credential model appropriate to my account.

#### US-002: Console OAuth flow creates secret-backed credential refs

As an operator, I want OAuth connect to result in managed secret refs so runtime can execute without interactive login.

#### US-003: Replica execution stays headless regardless of auth mode

As a platform owner, I want replica jobs to consume projected credentials only so loops run non-interactively in Kubernetes.

#### US-004: Credential lifecycle actions are operator-safe

As an operator, I want reconnect/refresh/disconnect actions so I can recover from expired or revoked credentials without manual pod-level intervention.

#### US-005: API key fallback remains available

As a release owner, I want API key mode available even when OAuth has outages so provider workflows remain operational.

### Acceptance Criteria

#### For US-001

- Provider detail UI offers both auth methods when supported.
- Selected method is persisted and reflected in status views.
- Negative path: unsupported method selection is blocked with actionable feedback.

#### For US-002

- OAuth start/callback succeeds and stores credential material in secret-backed refs.
- API responses return metadata/status only, never plaintext.
- Negative path: invalid callback/state results in `auth_callback_invalid` and no credential linkage.

#### For US-003

- Replica job spec includes only resolved env/file projections from secret refs.
- No runtime code path triggers browser/device/keychain auth.
- Negative path: missing/invalid credential refs fail loop dispatch with stable error classification.

#### For US-004

- Console exposes reconnect, refresh, and disconnect actions.
- Actions emit auditable events with actor, provider, and result status.
- Negative path: refresh failure surfaces `credential_refresh_failed` and clear remediation guidance.

#### For US-005

- API key submission path works independently of OAuth path health.
- Switching from OAuth to API key mode does not require runtime interactivity.
- Negative path: invalid API key is rejected with actionable validation error and does not overwrite a known-good credential reference.

### Non-Goals

- Building a generic external identity platform for all enterprise SSO scenarios in v1.
- Replacing provider feature-flag rollout controls.
- Supporting every provider in v1; initial scope is OpenAI and Claude.
- Exposing plaintext credential material in Console, API responses, logs, journals, or analytics.
- Requiring interactive auth inside replica pods.

## 3. AI System Requirements (If Applicable)

This feature is not an AI output quality feature, but it supports AI provider execution paths.

### Tool Requirements

- Smith Console for operator-facing setup and status UX.
- Smith API for auth orchestration, callback handling, and secret ref linkage.
- Smith secrets registry and Kubernetes secret projection path.
- Provider auth endpoints for OpenAI and Anthropic OAuth subscription flows.

### Evaluation Strategy

- Validate OAuth start/callback happy paths for OpenAI and Claude.
- Validate credential refresh behavior and expiry transitions.
- Validate headless replica launch with projected credentials only.
- Validate API key fallback when OAuth is unavailable.

## 4. Technical Specifications

### Architecture Overview

- Control-plane ownership: Console/API handle interactive credential onboarding and lifecycle.
- Runtime ownership: replica receives only normalized credential projection artifacts.
- Provider abstraction: runtime contract remains provider-agnostic even when provider internals differ.
- Security baseline: credentials are write-only from Console/API and returned only as references/metadata.

### Integration Points

#### Initial Scope

- Providers:
  - OpenAI (`codex`/`openai` paths)
  - Anthropic (`claude`/`anthropic` paths)
- Auth methods:
  - `api_key`
  - `oauth_subscription`

#### Console Surface

- Settings -> Providers (or Integrations if consolidated) -> provider detail pane.
- Provider detail includes auth method selector, status badge, validation timestamp, reconnect/refresh/disconnect controls.

#### Conceptual Data Model

- Provider credential record fields:
  - `id`
  - `provider_id` (`openai`, `claude`)
  - `auth_method` (`api_key`, `oauth_subscription`)
  - `status` (`connected`, `expiring`, `refresh_failed`, `disconnected`)
  - `secret_ref` (or grouped refs)
  - `account_hint` (non-secret display identifier)
  - `expires_at` (nullable for non-expiring API keys)
  - `last_validated_at`
  - `last_refresh_at`
  - `last_error_code`

#### Suggested API Operations

- `GET /v1/providers/{provider_id}/auth/methods`
- `GET /v1/providers/{provider_id}/credentials`
- `POST /v1/providers/{provider_id}/credentials`
- `POST /v1/providers/{provider_id}/oauth/start`
- `POST /v1/providers/{provider_id}/oauth/callback`
- `POST /v1/providers/{provider_id}/credentials/refresh`
- `POST /v1/providers/{provider_id}/credentials/disconnect`

All API responses return normalized credential state only and never plaintext secret content.

#### Runtime Contract

- Job generation resolves provider credential refs before building replica job specs.
- Replica receives projection artifacts only:
  - env var references for key-based providers,
  - secret file mounts for config-based providers,
  - or both when required.
- Replica never performs browser/device OAuth or token exchange.
- Invalid credential status at dispatch fails fast with stable error classification.

#### Provider Expectations

- OpenAI:
  - API key projection via `OPENAI_API_KEY`, or
  - OAuth-derived runtime projection managed by control plane.
- Claude:
  - API key projection via `ANTHROPIC_API_KEY`, or
  - OAuth-derived file projection via secret refs.

### Security and Privacy

- Secret values are write-only from Console/API.
- OAuth access and refresh material are encrypted at rest.
- Sensitive fields are redacted in logs, events, and error payloads.
- OAuth callback paths enforce state/nonce validation and short-lived sessions.
- Credential lifecycle actions are auditable with actor and correlation IDs.

### Stable Error Classes

- `auth_connect_failed`
- `auth_callback_invalid`
- `credential_missing`
- `credential_expired`
- `credential_refresh_failed`
- `credential_projection_failed`
- `provider_auth_unsupported`

## 5. Risks and Roadmap

### Phased Rollout

- MVP:
  - Provider credential data model and normalized API endpoints.
  - Console auth mode selection and status surface.
  - API key path end-to-end using secret refs.
- v1.1:
  - OAuth start/callback for OpenAI and Claude.
  - Dispatch-time credential validation and stable error mapping.
  - Reconnect and manual refresh workflows.
- v2.0:
  - Background refresh scheduler plus policy controls.
  - Additional providers on same auth-mode contract.
  - Optional credential broker extraction if control-plane boundary needs scaling.

### Technical Risks

- Provider OAuth contract drift may break callback or refresh flows.
  - Mitigation: provider-specific adapters, contract tests, and feature flags.
- Secret projection mismatches (path/env expectations) may break runtime execution.
  - Mitigation: provider projection conformance tests in CI and pre-dispatch validation.
- Token refresh race conditions may cause intermittent auth failures.
  - Mitigation: idempotent refresh semantics and lock/lease strategy by provider credential ID.
- Increased operational complexity from dual auth modes.
  - Mitigation: enforce a single normalized control-plane state model and clear operator UX.

## Dependencies

- `docs/prds/approved/smith_settings_ui_architecture_prd.md`
- `docs/prds/approved/smith_cli_architecture_prd.md`
- `docs/prds/approved/smith_github_auth_prd.md`

## Quality Gates

- `go test ./...`
- `npm --prefix frontend run check`
- `helm lint helm/smith`
- Integration tests for OAuth callback, refresh/expiry handling, headless dispatch, and API key fallback.

## Open Questions

- Should OAuth refresh be eager, lazy, or hybrid?
- Should OAuth runtime projection be standardized to file mounts across providers?
- Should OAuth subscription auth have dedicated provider feature flags for staged rollout?
