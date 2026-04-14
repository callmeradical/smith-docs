# Service Feature to PRD Matrix

Last updated: 2026-03-27

This matrix maps implemented features in `chat`, `api`, `core`, `console`, and `daemon` to the feature PRD pack in `.agents/tasks/feature-prds/`.

ADR alignment review for the same feature set is documented at:
- `docs/ops/adr-audit-and-feature-alignment.md`

Coverage labels:
- `mapped`: feature has a direct PRD in the pack
- `mapped-shared`: feature is covered as part of a broader PRD domain
- `gap`: feature exists but does not yet have a dedicated PRD in the pack

## API (`cmd/smith-api`)

| Feature | Evidence | PRD Mapping | Coverage |
| --- | --- | --- | --- |
| Health and readiness endpoints | `cmd/smith-api/bootstrap_servers.go` | `15-deployment-exposure-ingress.json` | mapped-shared |
| OAuth sign-in/callback/session/logout | `cmd/smith-api/handlers_auth_github_oauth.go` | `06-github-oauth-user-sessions.json` | mapped |
| Current user profile read/update | `cmd/smith-api/handlers_auth_github_oauth.go` (`/v1/users/me`) | `06-github-oauth-user-sessions.json` | mapped |
| GitHub App connect start/callback/manual | `cmd/smith-api/handlers_auth_github_app_installation.go` | `07-github-app-installation-repositories.json` | mapped |
| GitHub App installation status + repo catalog/refresh/attach/detach | `cmd/smith-api/handlers_auth_github_app_repositories.go` | `07-github-app-installation-repositories.json` | mapped |
| GitHub App automation policy/decisions/report | `cmd/smith-api/handlers_auth_github_app_automation_*.go` | `08-github-automation-governance.json` | mapped |
| Loop create/list/get/cleanup/stream | `cmd/smith-api/handlers_ingress.go`, `cmd/smith-api/handlers_streams.go` | `01-loop-orchestration-lifecycle.json`, `12-audit-stream-observability.json` | mapped-shared |
| Runtime control, terminal attach/command, lifecycle interventions | `cmd/smith-api/handlers_loops_runtime_control.go`, `cmd/smith-api/handlers_loops_lifecycle.go` | `02-runtime-control-interventions.json` | mapped |
| Environment preset endpoints | `cmd/smith-api/bootstrap_servers.go` (`/v1/environment/presets`) | `09-provider-project-secrets-config.json` | mapped-shared |
| PRD ingress + validate + by-id retrieval | `cmd/smith-api/handlers_ingress_external.go` | `05-prd-github-ingress.json` | mapped |
| GitHub issue ingress and webhook ingestion | `cmd/smith-api/handlers_ingress_external.go`, `cmd/smith-api/webhook_test.go` | `05-prd-github-ingress.json` | mapped |
| Audit list/stream endpoints | `cmd/smith-api/handlers_admin.go`, `cmd/smith-api/handlers_streams.go` | `12-audit-stream-observability.json` | mapped |
| Cost reporting endpoint | `cmd/smith-api/handlers_admin.go` (`/v1/reporting/cost`) | `12-audit-stream-observability.json` | mapped |
| Task contract APIs | `cmd/smith-api/handlers_tasks_documents.go` | `03-task-contracts-execution.json` | mapped |
| Document APIs and stream | `cmd/smith-api/handlers_documents*.go`, `cmd/smith-api/handlers_streams.go` | `04-document-workspace-prd-readiness.json` | mapped |
| Provider/project/secrets CRUD + onboarding credentials validation | `cmd/smith-api/handlers_admin_*.go` | `09-provider-project-secrets-config.json` | mapped |
| Onboarding readiness/repository activation helpers | `cmd/smith-api/handlers_admin_credentials_onboarding.go` | `07-github-app-installation-repositories.json`, `06-github-oauth-user-sessions.json` | mapped-shared |
| Feature capability API route group | route absent in `cmd/smith-api/bootstrap_servers.go` while UI expects `/v1/feature-capability/*` | `11-feature-capability-flow.json` | mapped (explicitly addresses gap) |
| gRPC loop service surface (`ListLoops`, `CreateLoop`, etc.) | `cmd/smith-api/grpc.go`, `cmd/smith-api/bootstrap_servers.go` | `16-api-grpc-surface-parity.json` | mapped |
| Swagger/OpenAPI served UI | `cmd/smith-api/main.go` (`/swagger/`) | `17-api-contract-docs-and-swagger-governance.json` | mapped |

## Chat (`cmd/smith-api`, gated behind `SMITH_FEATURE_CHAT_ENABLED`)

Note: `cmd/smith-chat` was never built. Chat functionality is gated behind `SMITH_FEATURE_CHAT_ENABLED` in `smith-api`. ADR-0007 has been superseded by ADR-0041.

| Feature | Evidence | PRD Mapping | Coverage |
| --- | --- | --- | --- |
| Chat health/readiness | gated in `cmd/smith-api` | `10-chat-service-assistant.json`, `15-deployment-exposure-ingress.json` | mapped-shared |
| Chat session/message API under `/v1/chat/` | gated in `cmd/smith-api` | `10-chat-service-assistant.json` | mapped |
| Commit action bridge to create loops via API | gated in `cmd/smith-api` | `10-chat-service-assistant.json` | mapped |
| UI resolve endpoint placeholder (`501`) | gated in `cmd/smith-api` | `10-chat-service-assistant.json` | mapped-shared |

## Core (`cmd/smith-core`)

| Feature | Evidence | PRD Mapping | Coverage |
| --- | --- | --- | --- |
| Unresolved state watcher/controller runtime | `cmd/smith-core/core_bootstrap.go`, `internal/source/core/controller.go` | `13-distributed-runtime-orchestration.json` | mapped |
| Lock acquisition and per-loop intent handling | `cmd/smith-core/core_state_intent.go` | `13-distributed-runtime-orchestration.json` | mapped |
| Replica job creation and dispatch namespace resolution | `cmd/smith-core/core_state_intent.go`, `cmd/smith-core/core_kube_jobs.go`, `cmd/smith-core/core_dispatch_namespace.go` | `13-distributed-runtime-orchestration.json` | mapped |
| Running-loop watchdog and missing-worker recovery | `cmd/smith-core/core_watchdog.go` | `13-distributed-runtime-orchestration.json` | mapped |
| Task contract reconciliation from loop state | `cmd/smith-core/reconcile_tasks.go` | `03-task-contracts-execution.json`, `13-distributed-runtime-orchestration.json` | mapped-shared |
| Core health/readiness endpoints | `cmd/smith-core/core_bootstrap.go` | `15-deployment-exposure-ingress.json` | mapped-shared |

## Console (`frontend/src`)

| Feature | Evidence | PRD Mapping | Coverage |
| --- | --- | --- | --- |
| Design language tokens and visual system primitives | `frontend/src/app.css`, shell components, route-level style patterns | `18-frontend-design-language-system.json` | mapped |
| Global shell navigation (pods/documents/tasks/feature flow/profile) | `frontend/src/lib/navigation.ts`, `frontend/src/lib/components/Sidebar.svelte` | `03-task-contracts-execution.json`, `04-document-workspace-prd-readiness.json`, `11-feature-capability-flow.json`, `06-github-oauth-user-sessions.json` | mapped-shared |
| Onboarding activation flow (sign-in/install/repository attach) | `frontend/src/routes/onboarding/+page.svelte` | `07-github-app-installation-repositories.json`, `06-github-oauth-user-sessions.json` | mapped |
| Settings profile/general/providers/projects/chat/integrations/secrets | `frontend/src/routes/settings/+page.svelte` | `06-github-oauth-user-sessions.json`, `09-provider-project-secrets-config.json`, `08-github-automation-governance.json`, `10-chat-service-assistant.json` | mapped-shared |
| Pods and pod-view runtime control UX | `frontend/src/routes/pods/+page.svelte`, `frontend/src/routes/pod-view/[id]/+page.svelte` | `01-loop-orchestration-lifecycle.json`, `02-runtime-control-interventions.json` | mapped-shared |
| Documents workspace UX | `frontend/src/routes/documents/+page.svelte` | `04-document-workspace-prd-readiness.json` | mapped |
| Task contract page + Kanban | `frontend/src/routes/tasks/+page.svelte`, `frontend/src/routes/tasks/kanban/+page.svelte` | `03-task-contracts-execution.json` | mapped |
| Assistant/chat page | `frontend/src/routes/assistant/+page.svelte` | `10-chat-service-assistant.json` | mapped |
| Feature capability 3-step UI | `frontend/src/routes/feature-capability/+page.svelte` | `11-feature-capability-flow.json` | mapped |
| Runtime feature flags gating | `frontend/src/lib/feature-flags.ts` | `09-provider-project-secrets-config.json` (flag governance), `11-feature-capability-flow.json`, `10-chat-service-assistant.json` | mapped-shared |

## Daemon (`cmd/smith-daemon`)

| Feature | Evidence | PRD Mapping | Coverage |
| --- | --- | --- | --- |
| Periodic cleanup loop scheduling and timeout controls | `cmd/smith-daemon/main.go` | `14-retention-cleanup-worker.json` | mapped |
| Retention policy loading and state eligibility selection | `cmd/smith-daemon/main.go` (`selectRetentionCandidates`) | `14-retention-cleanup-worker.json` | mapped |
| Loop deletion with dry-run mode and max-delete guard | `cmd/smith-daemon/main.go` | `14-retention-cleanup-worker.json` | mapped |
| Runtime artifact cleanup of jobs/pods | `cmd/smith-daemon/main.go` (`cleanupLoopRuntimeArtifacts`) | `14-retention-cleanup-worker.json` | mapped |
| Cleanup audit append and run summaries | `cmd/smith-daemon/main.go` | `14-retention-cleanup-worker.json`, `12-audit-stream-observability.json` | mapped-shared |
| Daemon health/readiness endpoints | `cmd/smith-daemon/main.go` | `15-deployment-exposure-ingress.json` | mapped-shared |

## Summary

Across the requested services (`chat`, `api`, `core`, `console`, `daemon`), feature domains are now mapped by the 19-PRD pack.

Cross-cutting delivery and release plumbing is covered by:
- `.agents/tasks/feature-prds/19-cicd-pipeline-plumbing.json`
- `.agents/tasks/feature-prds/20-smith-release-versioning-governance.json`

Remaining caveat: some items are intentionally `mapped-shared` where capability spans multiple domains rather than requiring a one-to-one dedicated PRD.

## Test Signals Reviewed

Representative test coverage reviewed during matrix evaluation:

- API: `cmd/smith-api/grpc_server_test.go`, `cmd/smith-api/handlers_auth_github_oauth_test.go`, `cmd/smith-api/handlers_auth_github_app_repositories_test.go`, `cmd/smith-api/execution_flow_e2e_test.go`
- Core/runtime: `cmd/smith-core/main_test.go`, `cmd/smith-core/core_dispatch_namespace_test.go`, `internal/source/core/controller_test.go`, `internal/source/core/watcher_test.go`
- Daemon: behavior and retention logic traced in `cmd/smith-daemon/main.go`; e2e retention references under `internal/source/e2e/*`
- Chat: chat feature is gated in `cmd/smith-api` behind `SMITH_FEATURE_CHAT_ENABLED`; `cmd/smith-chat` was never built; integration behavior validated through frontend/unit + API integration paths
- Console/frontend: route and feature coverage in `frontend/src/routes/settings/settings-page.test.ts`, `frontend/src/routes/onboarding/onboarding-page.test.ts`, `frontend/src/routes/tasks/tasks-page.test.ts`, `frontend/src/routes/tasks/kanban/page.test.ts`, plus feature module tests under `frontend/src/lib/*/*.test.ts`
