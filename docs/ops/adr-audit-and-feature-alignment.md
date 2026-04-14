# ADR Audit and Feature Alignment

Last updated: 2026-03-27

## What I reviewed

- ADR corpus under `docs/adrs/` (19 ADRs: `0001` to `0019`)
- Current implementation surfaces in `cmd/smith-api`, `cmd/smith-core`, `cmd/smith-daemon`, `frontend/src`
- Test signals in backend, core, daemon, and frontend suites
- Feature PRD pack in `.agents/tasks/feature-prds/`

## Executive takeaways

- ADR coverage is strong: most foundational architecture decisions are implemented and still aligned.
- Two previously uncovered decision areas now have dedicated PRDs:
  - gRPC surface parity (`16-api-grpc-surface-parity.json`)
  - Swagger/API contract governance (`17-api-contract-docs-and-swagger-governance.json`)
- Newer runtime/product decisions now have ADR drafts (proposed) to reduce architecture drift.

## ADR-by-ADR alignment

| ADR | Decision focus | Current alignment | Evidence | Test signals | PRD mapping |
| --- | --- | --- | --- | --- | --- |
| `0001` | etcd state machine + Kubernetes Jobs | aligned | `internal/source/store`, `cmd/smith-core/core_kube_jobs.go` | `internal/source/core/controller_test.go` | `01`, `13` |
| `0002` | single-writer locking + reconciliation repair | aligned | `cmd/smith-core/core_state_intent.go`, `internal/source/locking` | `internal/source/core/watcher_test.go` | `01`, `13` |
| `0003` | multi-ingress loop creation + environment contract | aligned | `cmd/smith-api/handlers_ingress_external.go` | `cmd/smith-api/webhook_test.go` | `05`, `01` |
| `0004` | provider registry and adapter interface | aligned | `internal/source/provider/*`, `cmd/smith-api/handlers_admin_providers.go` | `cmd/smith-api/admin_provider_project_onboarding_test.go` | `09` |
| `0005` | completion saga code/state sync | partially aligned (needs explicit current-state verification) | `internal/source/store`, loop completion paths in api/core | `cmd/smith-api/execution_flow_e2e_test.go` | `01`, `12` |
| `0006` | provider credentials in Kubernetes secrets | aligned | `cmd/smith-api/bootstrap_config.go`, Helm secret refs | `cmd/smith-api/admin_provider_project_onboarding_test.go` | `09` |
| `0007` | dedicated chat service boundary | superseded by ADR-0041 | `cmd/smith-chat` was never built; chat gated behind `SMITH_FEATURE_CHAT_ENABLED` in `smith-api`; superseded by ADR-0041 (Remove smith-chat Service Boundary) | — | `10` |
| `0008` | `smithctl` as primary operator interface | mostly aligned (naming drift: `smith ctl` entrypoint) | `internal/cli/control/main.go`, `cmd/smith/main.go` | CLI command tests in control package | `09`, `07`, `15` |
| `0009` | contract-first: swagger + gRPC + client + MCP | partially aligned (now explicitly planned) | `cmd/smith-api/grpc.go`, `cmd/smith-api/main.go`, `pkg/client/v1`, `cmd/smith-mcp/main.go` | `cmd/smith-api/grpc_server_test.go` | `16`, `17` |
| `0010` | Helm as deployment contract | aligned | `helm/smith/*`, `mise.toml` deploy tasks | chart render/lint and acceptance scripts | `15` |
| `0011` | mount PRD input via ConfigMap | aligned | runtime workspace/input mount wiring in core/replica paths | e2e execution/task tests | `04`, `03` |
| `0012` | provider-specific runtime invocation | aligned | provider-type flags and runtime invocation paths | provider validation + execution tests | `09`, `10` |
| `0013` | migrate operator frontend to Svelte 5 | aligned | `frontend/src/*` route structure and components | `frontend/src/routes/**/*.test.ts` | `03`, `04`, `06`-`11` |
| `0014` | stable short-hash id generation | aligned | loop id generation logic in api/model | `cmd/smith-api/loop_id_generation_test.go` | `01` |
| `0015` | local CI parity via `act` | aligned | hooks/ci workflow + AGENTS guidance | local CI script/test flows | `15`, `17` |
| `0016` | PRD readiness as ingress gate | aligned | readiness handlers and ingress validation flow | readiness and onboarding tests | `04`, `05` |
| `0017` | standardize CI runtimes and docs build path | aligned | workflow/runtime files and docs build container path | CI workflow checks | `15`, `17` |
| `0018` | daemon retention cleanup with ConfigMap reload | aligned | `cmd/smith-daemon/main.go`, daemon policy configmap | `cmd/smith-daemon/main_test.go` | `14` |
| `0019` | task-contract-gated loop execution | aligned | task handlers + core task reconciliation | `frontend/src/routes/tasks/*test.ts`, api task tests | `03` |

## New ADR drafts added

The following ADR drafts were added as `Proposed`:

1. `docs/adrs/0020-path-based-ingress-exposure-with-traefik.md`
2. `docs/adrs/0021-persisted-user-identity-and-auth-sessions.md`
3. `docs/adrs/0022-github-app-manual-connect-cli-first-fallback.md`
4. `docs/adrs/0023-consolidated-multi-target-container-build.md`

## Recommended follow-up

- Add ADR status metadata (`proposed` / `accepted` / `superseded`) to each ADR for easier lifecycle tracking.
- Move proposed ADRs to accepted/superseded as implementation and rollout evidence matures.
- Link each ADR to its canonical feature PRD(s) so architecture and execution planning stay synchronized.
