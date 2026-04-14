# GitHub Issue Provider Migration Runbook

This runbook controls staged migration from legacy `smith-api` GitHub automation to `smith-provider-github`.

## Flags

Set on `smith-api`:

- `SMITH_ISSUE_PROVIDER_SERVICE_MODE`:
  - `true`: provider service is primary ingress path for GitHub webhook/manual issue flow dispatch.
  - `false`: legacy in-api GitHub reconciliation remains primary.
- `SMITH_ISSUE_PROVIDER_SHADOW_MODE`:
  - `true`: dispatches to provider service and legacy path, but legacy remains effect-applier.
  - `false`: no shadow dual-dispatch.
- `SMITH_ISSUE_PROVIDER_FALLBACK_MODE`:
  - `true`: when provider-primary dispatch fails, legacy path is executed and response is marked degraded fallback.
  - `false`: when provider-primary dispatch fails, API returns explicit degraded status (no silent drop).
- `SMITH_ISSUE_PROVIDER_GITHUB_BASE_URL`:
  - Base URL for provider service (example: `http://smith-provider-github:8084`).
- `SMITH_ISSUE_PROVIDER_GITHUB_TOKEN`:
  - Optional bearer token for API -> provider service requests.
- `SMITH_ISSUE_PROVIDER_GITHUB_TIMEOUT`:
  - Request timeout for API -> provider service dispatch (default `10s`).

## Precedence

Mode precedence is deterministic:

1. `SMITH_ISSUE_PROVIDER_SHADOW_MODE=true` -> `shadow` mode
2. else `SMITH_ISSUE_PROVIDER_SERVICE_MODE=true` -> `provider-primary` mode
3. else -> `legacy` mode

`SMITH_ISSUE_PROVIDER_FALLBACK_MODE` is only used when `provider-primary` dispatch fails.

## Rollout Stages

1. Baseline legacy:
   - `SERVICE_MODE=false`
   - `SHADOW_MODE=false`
   - `FALLBACK_MODE=false`
2. Shadow validation:
   - `SERVICE_MODE=true`
   - `SHADOW_MODE=true`
   - `FALLBACK_MODE=false`
   - Expect legacy API behavior plus shadow diff audit records:
     - `github-issue-migration-shadow-diff`
     - `github-issue-migration-shadow-provider-failed`
3. Provider primary with guarded fallback:
   - `SERVICE_MODE=true`
   - `SHADOW_MODE=false`
   - `FALLBACK_MODE=true`
   - Provider is primary, but transport/service failures fall back to legacy with response markers:
     - `migration_mode: provider-primary-fallback-legacy`
     - `fallback_activated: true`
4. Provider primary strict:
   - `SERVICE_MODE=true`
   - `SHADOW_MODE=false`
   - `FALLBACK_MODE=false`
   - Provider failures return explicit degraded responses (503) with:
     - `status: degraded`
     - `reason: provider-service-unavailable` (or `provider-service-not-configured`)

## Rollback

Emergency rollback to legacy-only behavior:

1. Set:
   - `SMITH_ISSUE_PROVIDER_SERVICE_MODE=false`
   - `SMITH_ISSUE_PROVIDER_SHADOW_MODE=false`
2. Keep `SMITH_ISSUE_PROVIDER_FALLBACK_MODE` as-is (ignored when service mode is false).
3. Restart/roll deployments.
4. Confirm webhook/manual issue flow responses show `migration_mode: legacy`.

## Operational Checks

- Monitor `github-issue-migration-provider-degraded` and `github-issue-migration-provider-fallback` audit events.
- During shadow stage, monitor `diff_count`/`diff_fields` in `github-issue-migration-shadow-diff`.
- During provider-primary strict stage, alert on sustained degraded responses.
