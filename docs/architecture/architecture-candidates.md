# Architecture Deepening Candidates

Identified 2026-04-02. Updated 2026-04-02 with implementation progress.

## Progress Summary

| # | Candidate | Status | Notes |
|---|-----------|--------|-------|
| 1 | GitHub Ingress → Provider | **Done** | `internal/source/provider/github/` with Client interface, HTTPClient impl. All API calls extracted. |
| 2 | Server God Struct | **Planned** | 7 domain groupings documented. Migrate one at a time starting with GitHub. |
| 3 | PRD Validation → Separate Module | **Closed** | Model package is only ~4K LOC total, not 31K. Split not justified. |
| 4 | Wide StateStore → Narrow Interfaces | **Done** | 8 focused interfaces (LoopStateReader, JournalStore, AuditStore, etc). Backward compatible. |
| 5 | Provider K8s → Pluggable Backend | **Done** | `internal/source/provider/k8s/` subpackage. Provider package has zero k8s.io imports. |
| 6 | Frontend AppState → Separate App | **Ready** | Already self-contained. Repo-level extraction needed. |

---

## 1. GitHub Ingress Megamodule → Deep Ingress Engine

**Cluster:**
- `cmd/smith-api/handlers_ingress_external.go` (2,544 LOC)
- `cmd/smith-api/github_webhook_side_effects.go` (690 LOC)
- `cmd/smith-api/github_webhook_commands.go`
- `cmd/smith-api/github_webhook_run_controls.go`
- `cmd/smith-api/github_issue_migration.go` (470 LOC)
- `cmd/smith-api/github_planning_context.go`

**Why they're coupled:** All 5-6 files coordinate "what happens when a GitHub event arrives" — parsing, state machine transitions, label management, plan posting, side effects. Modifying a single lifecycle transition requires editing 2-3 files and understanding all 5.

**Dependency category:** Internal implementation coupling (shared `*server` receiver, shared state machine concepts)

**Test impact:** Currently tested via E2E integration tests only. A deep ingress engine with a small boundary interface would let you test webhook-to-outcome mappings directly without standing up the full server.

---

## 2. Monolithic `server` Struct (37 fields) → Domain-Scoped Service Objects

**Cluster:**
- `cmd/smith-api/server_types.go` (262 LOC, 37 fields)
- 217 handler methods across 59 files
- `cmd/smith-api/helpers_provider_project.go` (533 LOC)
- `cmd/smith-api/helpers_common.go`

**Why they're coupled:** Every handler receives `*server` with all 37 dependencies. Functions like `buildConsolidationReadinessIndex()` take `*server` as a parameter, defeating testability extraction.

**Dependency category:** Structural coupling (god object pattern)

**Test impact:** Handler tests currently require creating a full `server` with all fields populated. Scoped service objects would allow testing handlers with only their actual dependencies.

---

## 3. PRD Validation + Parsing (31K LOC) → Deep Document Processing Module

**Cluster:**
- `internal/source/model/prd_validation.go` (13K LOC)
- `internal/source/model/prd_markdown.go` (18K LOC)
- Callers in ingress, documents handlers, task contract validation, planning context

**Why they're coupled:** `ParsePRDMarkdown()` with 6 embedded regex patterns is called from 4 different subsystems. Importing `model` for a simple enum pulls in the entire PRD validation engine. No dedicated unit tests for validation logic.

**Dependency category:** Conceptual coupling (domain types + validation logic + parsing in one package)

**Test impact:** PRD validation is currently tested only through integration paths. A standalone module would enable direct testing of parsing rules and validation constraints.

---

## 4. Wide `StateStore` Interface (23 methods) → Narrow Domain Stores

**Cluster:**
- `internal/source/store/interface.go` (23 methods)
- `internal/source/store/mem_store.go` (1,407 LOC)
- 5 etcd implementation files
- `internal/source/store/contracts/` interfaces

**Why they're coupled:** Single interface spans 6 concerns (states, anomalies, documents, tasks, journal, handoffs). Implementing or mocking this interface requires providing all 6 concern areas even when testing one.

**Dependency category:** Interface coupling (fat interface anti-pattern)

**Test impact:** Test setup requires full store implementation. Narrow stores would allow targeted mocks and focused persistence tests.

---

## 5. Provider Package Hardcoded to K8s → Pluggable Credential Backend

**Cluster:**
- 40+ files in `internal/source/provider/`
- `internal/source/provider/github_app_installation_store.go`
- `internal/source/provider/github_app_automation_policy_store.go`
- Project credential stores

**Why they're coupled:** Stores directly import `k8s.io/client-go/kubernetes`, hardcoding the storage backend. Auth managers, installation stores, and credential stores all assume k8s secrets.

**Dependency category:** Cross-boundary dependency (infrastructure coupling)

**Test impact:** Provider tests must mock k8s client. A pluggable backend would allow in-memory implementations for testing and alternative deployments.

---

## 6. Frontend Global AppState (48 fields) → Scoped State Domains

**Cluster:**
- `frontend/src/lib/stores.ts` (48-field `AppState`)
- Mutations scattered across 40+ components
- `frontend/src/lib/api.ts`

**Why they're coupled:** Single writable store with implicit mutations from every component. Adding an auth flow requires understanding where `authenticated` is mutated across 5+ components. `podCreateStep` acts as a state machine without explicit transitions.

**Dependency category:** Structural coupling (god store pattern, frontend analogue of #2)

**Test impact:** Component tests must mock the entire `appState`. Scoped stores would allow testing components with only their relevant state slice.
