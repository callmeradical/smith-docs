# CLI vs Console API Coverage Report

Date: 2026-03-31
Scope: Frontend production endpoint usage (`frontend/src`, excluding `*.test.*`) compared against generated CLI route catalog (`internal/cli/control/routes_catalog_gen.go`, sourced from `cmd/smith-api/bootstrap_servers.go`).

## Executive Summary

- Frontend production endpoint refs found: 45
- Registered/catalogued API endpoints found: 64
- Frontend refs covered by catalog: 43/45 (95.6%)
- Frontend refs not covered by catalog: 2

CLI parity conclusion:
- For every catalogued API endpoint, CLI parity is effectively complete via generated resources (`smith <resource> <command>`) and low-level escape hatches (`smith api call`, `smith api request`).
- There are still console surfaces that target endpoints not currently registered in smith-api (details below), so those are not fully controllable from CLI today.

## Settings Coverage (Your Specific Concern)

Settings-related endpoint refs (settings page + provider/project drawers): 23
Settings refs covered by catalog: 23/23
Settings refs not covered: 0

Covered settings surfaces:
- Preferences/profile: `GET/PATCH /v1/users/me`
- Sessions/security: `GET/DELETE /v1/auth/sessions`, `DELETE /v1/auth/sessions/{id}`
- Secrets: `GET/POST /v1/secrets`, `GET/PUT/DELETE /v1/secrets/{id}`
- Providers: `GET/POST /v1/providers`, `GET/PUT/DELETE /v1/providers/{id}`, `GET /v1/providers/catalog`
- Projects: `GET/POST /v1/projects`, `GET/PUT/DELETE /v1/projects/{id}`
- Integrations: status/repositories/attach/detach/refresh/automation policy/decisions
- Onboarding readiness and daemon cleanup settings/tasks

Settings gap:
- None. Settings endpoint coverage is complete in the generated catalog.

## Frontend Endpoints Not In Catalog

1. `/v1/feature-capability/execute`
2. `/v1/feature-capability/runs/` (run status)

## Findings By Gap

### 1) Feature capability endpoints
- Frontend uses them in `frontend/src/lib/feature-capability/execution.ts`.
- No corresponding route registrations were found in `cmd/smith-api/bootstrap_servers.go`.
- Effect: UI flow is API-targeted, but backend routes are not registered; CLI cannot reach non-existent routes.

### 2) Planning + GitHub App project test endpoints (now fixed)
- `POST /v1/planning/issue` is now registered and appears in route catalog alias `planning.issue`.
- `POST /v1/projects/github-app/test` is now registered and appears in route catalog alias `projects.github-app.test`.
- Effect: both are now reachable from CLI generated resources and `smith api call`.

## What This Means For CLI Control

- Yes for most of console functionality (including settings preferences and secrets): covered and reachable now.
- Not yet for feature capability endpoints, because they are not fully registered/exposed by smith-api.

## Recommended Fixes

1. Register feature capability routes once handlers exist (or add handlers first if missing):
   - `/v1/feature-capability/execute`
   - `/v1/feature-capability/runs/{id}`
   - `/v1/feature-capability/runs/{id}/retry`
2. Regenerate route catalog:
   - `go run ./cmd/smith-client-gen export-route-catalog --source cmd/smith-api/bootstrap_servers.go --out internal/cli/control/routes_catalog_gen.go`
3. Re-run CLI tests and expose commands in help where appropriate.
