# Smith Project Feature Evaluation

Last updated: 2026-03-27

## Scope

This evaluation inventories user-visible and operator-visible features currently implemented in this repository.

Reviewed sources:
- control-plane routes in `cmd/smith-api/bootstrap_servers.go`
- core/runtime components in `cmd/smith-core`, `cmd/smith-daemon`, and `internal/source/*`
- CLI surfaces in `internal/cli/control/main.go` and `cmd/smith/main.go`
- console surfaces in `frontend/src/routes/*` and shared UI modules under `frontend/src/lib/*`
- deployment/runtime configuration in `helm/smith/*`, `docker/*`, and `mise.toml`
- test coverage inventory under `cmd/smith-api/*test*.go`, `frontend/src/**/*.test.ts`, and `internal/source/e2e/*.go`

Status labels used in this document:
- `live`: implemented and wired across backend + at least one operator surface
- `flagged`: implemented but gated by runtime feature flags
- `partial`: present in one layer (UI or API) but not fully wired end-to-end
- `ops`: operational/platform capability (not an end-user feature)

## Feature Inventory

| Domain | Current State | Surface | Status | Evidence |
| --- | --- | --- | --- | --- |
| Loop orchestration and lifecycle | Loops are created, listed, updated, and transitioned through `unresolved -> running -> synced/flatline/cancelled` with state/transition validation. | API, CLI, Console | live | `internal/source/model/types.go`, `internal/source/model/transitions.go`, `cmd/smith-api/handlers_ingress.go`, `frontend/src/routes/pods/+page.svelte`, `internal/cli/control/main.go` |
| Runtime control and operator interventions | Runtime target lookup, terminal attach/detach, command dispatch, pause/resume/cancel, and override interventions are implemented. | API, CLI, Console | live | `cmd/smith-api/handlers_loops_runtime_control.go`, `cmd/smith-api/handlers_loops_lifecycle.go`, `cmd/smith-api/handlers_loops_observability.go`, `frontend/src/routes/pod-view/[id]/+page.svelte` |
| Task contracts and task-driven execution | Task contracts support draft/validated/approved/running/completed/blocked lifecycle; approved tasks can start loops; Kanban lane mapping is implemented. | API, CLI, Console | live | `internal/source/model/task_contract.go`, `cmd/smith-api/handlers_tasks_documents.go`, `frontend/src/routes/tasks/+page.svelte`, `frontend/src/routes/tasks/kanban/+page.svelte` |
| Document workspace and PRD readiness | Documents can be created/edited/archived/built; PRD readiness/validation diagnostics are integrated into document build flows. | API, Console | live | `cmd/smith-api/handlers_documents.go`, `cmd/smith-api/handlers_documents_delivery.go`, `frontend/src/routes/documents/+page.svelte`, `frontend/src/lib/documents/prd-validation.ts` |
| PRD and GitHub ingress | PRD ingress, PRD validation/by-id APIs, GitHub issue ingress, and webhook ingestion are implemented. | API, CLI | live | `cmd/smith-api/handlers_ingress_external.go`, `internal/cli/control/main.go`, `README.md` |
| GitHub OAuth auth + persisted user/session | OAuth sign-in, session lookup/logout, and `GET/PATCH /v1/users/me` profile updates are implemented with persisted user/session stores. | API, Console | live | `cmd/smith-api/handlers_auth_github_oauth.go`, `cmd/smith-api/bootstrap_config.go`, `frontend/src/routes/settings/+page.svelte` |
| GitHub App installation and repository attachment | Connect start/callback/status, repository catalog refresh, attach/detach, and manual connect endpoint are implemented. | API, CLI, Console (partially wired callback UX) | live | `cmd/smith-api/handlers_auth_github_app_installation.go`, `cmd/smith-api/handlers_auth_github_app_repositories.go`, `internal/cli/control/main.go`, `frontend/src/routes/onboarding/+page.svelte` |
| GitHub App automation governance | Automation policy, decision feed, and report endpoints are implemented. | API, Console Settings | live | `cmd/smith-api/handlers_auth_github_app_automation_policy.go`, `cmd/smith-api/handlers_auth_github_app_automation_decisions.go`, `cmd/smith-api/handlers_auth_github_app_automation_report.go`, `frontend/src/routes/settings/+page.svelte` |
| Provider, project, and secrets configuration | Provider profiles, projects, onboarding credentials validation, and secrets management APIs are available and surfaced in Settings. | API, CLI, Console | live | `cmd/smith-api/handlers_admin_providers.go`, `cmd/smith-api/handlers_admin_secrets_projects.go`, `cmd/smith-api/handlers_admin_credentials_onboarding.go`, `frontend/src/routes/settings/+page.svelte` |
| Frontend design language system | Tokenized visual primitives exist (palette, surfaces, shell, onboarding theme) but route-level hardcoded style drift remains. | Console | partial | `frontend/src/app.css`, `frontend/src/routes/settings/+page.svelte`, `frontend/src/routes/onboarding/+page.svelte`, `frontend/src/lib/components/Sidebar.svelte` |
| Chat service and operator assistant | Chat functionality is gated behind `SMITH_FEATURE_CHAT_ENABLED` in `smith-api`; no dedicated chat service exists. | API, Console | flagged | `frontend/src/lib/chat/transport.ts`, `frontend/src/routes/assistant/+page.svelte`, `frontend/src/lib/feature-flags.ts`, `helm/smith/values.yaml` |
| Feature capability flow | UI execution flow exists (execute/retry/status polling), but API route group is not registered in smith-api route bootstrap. | Console UI only | partial | `frontend/src/routes/feature-capability/+page.svelte`, `frontend/src/lib/feature-capability/execution.ts`, `cmd/smith-api/bootstrap_servers.go` |
| Audit and stream observability | Loop stream, document stream, audit stream, and cost reporting are implemented. | API, CLI, Console | live | `cmd/smith-api/handlers_streams.go`, `cmd/smith-api/handlers_admin.go`, `internal/cli/control/main.go` |
| Distributed runtime orchestration | Core unresolved watcher/controller, lock manager, and Kubernetes job scheduling are implemented. | Runtime internals | ops | `cmd/smith-core/core_bootstrap.go`, `internal/source/core/controller.go`, `cmd/smith-core/core_kube_jobs.go`, `cmd/smith-core/core_types.go` |
| Retention and cleanup worker | Daemon performs periodic cleanup with retention policy and runtime artifact pruning logic. | Runtime internals | ops | `cmd/smith-daemon/main.go`, `helm/smith/templates/daemon-policy-configmap.yaml` |
| Deployment and exposure model | Multi-image Helm deployment with API/console/chat services and optional path-based ingress (`/`, `/api`, `/chat`) is implemented. | Helm, Docker, mise | live | `helm/smith/templates/*`, `helm/smith/templates/ingress.yaml`, `helm/smith/values.yaml`, `docker/services.Dockerfile`, `docker-bake.hcl`, `mise.toml` |

## Feature Flags and Environment Notes

Feature visibility depends on runtime config values injected into the console.

Default chart values (`helm/smith/values.yaml`):
- `console.featureFlags.tasks`: `false`
- `console.featureFlags.tasksKanban`: `false`
- `console.featureFlags.chat`: `false`
- `console.featureFlags.integrations`: `false`
- `console.featureFlags.secrets`: `false`
- `console.featureFlags.featureCapability`: `false`

Local profile overrides (`helm/smith/values/local.yaml`) currently enable several of these surfaces for development.

## Documentation Coverage Evaluation

Current active docs directory (`docs/`) includes:
- `docs/onboarding-activation-visual-delta-audit.md`
- `docs/privacy-policy.md`
- `docs/terms-of-service.md`

README now points to canonical documentation under `docs/`. The mapping reference is maintained in `docs/ops/readme-doc-link-map.md`.

One known content gap remains in the docs corpus:
- no internal equivalent currently exists for a dedicated combined task-contracts and feature-capability guide (recommended as separate docs in the internal backlog)

## Testing and Verification Coverage Snapshot

Strengths:
- backend API tests are extensive for auth, GitHub App flows, terminal control, and ingress (`cmd/smith-api/*test*.go`)
- frontend unit tests cover major routes and feature modules (`frontend/src/**/*.test.ts`)
- end-to-end integration suites exist for ingress/environment/skills/concurrency (`internal/source/e2e/*.go`)

Observed risk areas:
- feature-capability appears UI-led without currently registered API routes in `smith-api`
- callback path UX for GitHub App install depends on correct proxied callback URL configuration (`/api/integrations/github-app/connect/callback`)

## Recommended Documentation Deliverables

Priority 1 (core operator usability):
1. `docs/ops/feature-index.md`: single source of truth for feature catalog, status, and entry points.
2. `docs/ops/auth-and-identity.md`: OAuth, user/session model, profile API contract.
3. `docs/ops/github-app-integration.md`: install/connect, repository attach, automation policy, CLI fallback flow.
4. `docs/ops/loop-lifecycle-and-runtime-control.md`: lifecycle states, terminal attach, override semantics.
5. `docs/ops/deployment-and-ingress.md`: service exposure model (`/`, `/api`, `/chat`) and callback URL rules.

Priority 2 (deeper contributor and architecture docs):
1. `docs/ops/task-contracts.md`: schema, transitions, loop creation from tasks.
2. `docs/ops/documents-and-prd-flow.md`: document lifecycle + PRD readiness/build behavior.
3. `docs/user-guide/feature-flags.md`: runtime flag matrix and environment-specific defaults.
4. `docs/ops/testing-matrix.md`: backend/frontend/e2e test map and expected gates.

## Summary

The project has a strong, multi-surface core: loop lifecycle control, task/document workflows, GitHub auth/integration, and distributed runtime orchestration are implemented and test-backed. The main feature-level gaps are documentation discoverability (active docs path drift) and one notable partial area (`feature-capability`) where UI expectations currently outpace API route registration.

Feature-by-feature Ralph PRDs created from this evaluation are available in:
- `.agents/tasks/feature-prds/`
