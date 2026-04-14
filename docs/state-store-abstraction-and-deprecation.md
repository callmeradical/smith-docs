# State Store Abstraction and Deprecation Guide

This guide defines the long-term storage boundaries introduced by the StateStore partition work, how the compatibility adapter is expected to be used during migration, and how to extend the system with new collection backends.

Use this document with:

- `docs/state-store-migration-order.md` for package migration sequencing.
- `internal/source/store/contracts/interfaces.go` for the authoritative contract signatures.
- `internal/source/store/legacy_state_store_adapter.go` for compatibility behavior and deprecation markers.

## Abstraction Boundaries

| Boundary | Owns | Must Not Own | Primary code |
| --- | --- | --- | --- |
| `contracts.TransitionEngine` | Loop lifecycle transitions and lifecycle state reads (`Transition`, `GetState`) | Document/task CRUD, journal APIs, audit APIs, lock APIs | `internal/source/store/contracts/interfaces.go`, `internal/source/store/transition_engine.go` |
| `contracts.Collection[T]` | Typed secondary-entity persistence (`Get`, `Put`, `List`, `Watch`) | Loop lifecycle transitions and broad cross-entity store concerns | `internal/source/store/contracts/interfaces.go`, `internal/source/store/collections.go`, `internal/source/docstore/store.go` |
| `store.StateStore` (legacy) | Backward-compatible broad interface for untouched callers | New feature development in migrated packages | `internal/source/store/interface.go`, `internal/source/store/legacy_state_store_adapter.go` |

Rules:

1. New lifecycle call sites should depend on `contracts.TransitionEngine`.
2. New document/task call sites should depend on `contracts.Collection[T]`.
3. `store.StateStore` is transitional and should not be introduced into newly migrated packages.
4. Migration guard tests enforce these boundaries:
   - `internal/source/store/contracts/migration_guard_test.go`
   - `internal/source/store/contracts/test_double_guard_test.go`

## Compatibility Adapter Lifecycle

The compatibility adapter (`store.NewLegacyStateStoreAdapter`) exists to keep untouched callers operating while migration happens incrementally.

Lifecycle phases:

1. **Foundation**
   - Instantiate focused contracts from the current backend:
   - `store.NewTransitionEngine(stateStore)`
   - `store.NewDocumentCollection(stateStore)` / `docstore.NewCollection(documentStore)`
   - `store.NewTaskCollection(stateStore)`
2. **Bridge**
   - For legacy callers that still require `store.StateStore`, inject:
   - `store.NewLegacyStateStoreAdapter(transitionEngine, documentCollection, taskCollection)`
3. **Migration**
   - Move call sites package-by-package to focused contracts (see `docs/state-store-migration-order.md`).
   - Keep compatibility adapter only where migration is not complete.
4. **Retirement**
   - Remove remaining `store.StateStore` dependencies from migrated packages.
   - Remove compatibility adapter wiring when no runtime path requires it.

Failure modes to expect during migration:

- Missing focused dependencies in the adapter return `ErrLegacyAdapterMisconfigured`.
- Unsupported legacy methods return `ErrLegacyAdapterUnsupported` plus explicit migration guidance text.
- Certain watch methods intentionally return closed channels instead of panicking for unsupported paths.

## Deprecated StateStore Method Migration Matrix

Completion is blocked if deprecated `StateStore` methods are not documented with migration targets. Use this matrix as the source of truth when removing legacy callers.

| Legacy `StateStore` method | Adapter behavior | Migration target |
| --- | --- | --- |
| `Close` | Supported; no-op in compatibility adapter | Remove broad store dependency; close concrete backend resources where owned |
| `GetState` | Bridged via `TransitionEngine.GetState` | `TransitionEngine.GetState` |
| `PutState` | Bridged with revision checks; create-only (`expectedRevision == 0`) is intentionally unsupported | `TransitionEngine.Transition` + caller-owned revision/read semantics |
| `PutStateFromCurrent` | Bridged through `GetState` + `PutState` | Caller-specific logic using `TransitionEngine.GetState` + `TransitionEngine.Transition` |
| `ListStates` | Unsupported (`ErrLegacyAdapterUnsupported`) | Targeted lifecycle reads through `TransitionEngine`; avoid broad state scans |
| `DeleteLoop` | Unsupported | Dedicated loop cleanup flow (not `Collection[T]`) |
| `WatchState` | Returns closed channel in adapter | Dedicated lifecycle/event streaming flow |
| `PutAnomaly` | Unsupported | Dedicated anomaly storage flow |
| `GetAnomaly` | Unsupported | Dedicated anomaly storage flow |
| `PutDocument` | Bridged via `Collection[Document].Put` | `Collection[Document].Put` |
| `GetDocument` | Bridged via `Collection[Document].Get` | `Collection[Document].Get` |
| `ListDocuments` | Bridged via `Collection[Document].List` | `Collection[Document].List` |
| `DeleteDocument` | Unsupported (collection contract intentionally omits delete) | Focused document store delete API (`docstore.Store.DeleteDocument`) |
| `WatchDocuments` | Bridged via `Collection[Document].Watch` | `Collection[Document].Watch` |
| `PutTaskContract` | Bridged via `Collection[TaskContract].Put` | `Collection[TaskContract].Put` |
| `GetTaskContract` | Bridged via `Collection[TaskContract].Get` | `Collection[TaskContract].Get` |
| `ListTaskContracts` | Bridged via `Collection[TaskContract].List` | `Collection[TaskContract].List` |
| `AppendJournal` | Unsupported | Dedicated journal storage contract |
| `ListJournal` | Unsupported | Dedicated journal storage contract |
| `ListJournalSinceWithRevision` | Unsupported | Dedicated incremental journal contract |
| `WatchJournal` | Returns closed channel | Dedicated journal watch contract |
| `WatchJournalWithRev` | Returns closed channel | Dedicated journal watch contract |
| `AppendHandoff` | Unsupported | Dedicated handoff storage contract |
| `GetLatestHandoff` | Unsupported | Dedicated handoff storage contract |
| `ListHandoffs` | Unsupported | Dedicated handoff storage contract |
| `AppendOverride` | Unsupported | Dedicated override storage contract |
| `ListOverrides` | Unsupported | Dedicated override storage contract |
| `AppendAudit` | Unsupported | Focused audit storage contract |
| `ListAudit` | Unsupported | Focused audit storage contract |
| `WatchAudit` | Returns closed channel | Focused audit watch contract |
| `NextSequence` | Unsupported | Dedicated sequence generator API |
| `RecordPhase` | Unsupported | Dedicated journal/phase contract |
| `SetStateSynced` | Bridged via `TransitionEngine.Transition` to `synced` | `TransitionEngine.Transition` |
| `SetStateUnresolved` | Bridged via `TransitionEngine.Transition` to `unresolved` | `TransitionEngine.Transition` |
| `ReadLock` | Unsupported | Focused locking contract (`locking.LeaseStore` path) |
| `PutLockIfRevision` | Unsupported | Focused locking compare-and-set contract |
| `DeleteLockIfRevision` | Unsupported | Focused locking delete contract |

## Backend Extension Guidance: New Collection Backend Checklist

Use this checklist when adding a new backend for documents, tasks, or another secondary entity.

1. Implement the focused contract first.
   - Provide concrete `Get`, `Put`, `List`, and `Watch`.
   - Keep the implementation typed; callers should not need runtime type assertions.
2. Preserve watcher semantics intentionally.
   - If the backend supports watches, return backend watch channels directly.
   - If watch is unsupported, return a closed channel explicitly.
   - Ensure cancellation/close behavior is documented and tested.
3. Validate entities before write.
   - Reject malformed entities with explicit errors.
   - For tasks, align with validation patterns used by `ErrTaskValidation`.
4. Keep lifecycle boundaries strict.
   - Do not add lifecycle transition logic to collection backends.
   - Keep loop state transitions inside `TransitionEngine`.
5. Wire dependency injection through focused interfaces.
   - `newAPIServer` requires explicit `documentCollection` and `taskCollection` dependencies.
   - Startup should fail fast on missing focused dependencies.
6. Add regression tests before rollout.
   - Collection parity tests (`List`/`Watch`) for backend behavior.
   - API tests confirming focused dependencies are used and payloads remain unchanged.
   - Guard tests stay green (`migration_guard_test.go`, `test_double_guard_test.go`).
7. Keep legacy adapter behavior explicit.
   - If a legacy method cannot map cleanly to the new backend, return unsupported guidance instead of silently widening the contract.

### Minimal Collection Backend Skeleton

```go
type WidgetCollection struct {
	delegate widgetBackend
}

func (c WidgetCollection) Get(ctx context.Context, id string) (Widget, bool, error) {
	return c.delegate.GetWidget(ctx, id)
}

func (c WidgetCollection) Put(ctx context.Context, entity Widget) error {
	if err := validateWidget(entity); err != nil {
		return err
	}
	return c.delegate.PutWidget(ctx, entity)
}

func (c WidgetCollection) List(ctx context.Context) ([]Widget, error) {
	return c.delegate.ListWidgets(ctx)
}

func (c WidgetCollection) Watch(ctx context.Context) <-chan Widget {
	if c.delegate.SupportsWatch() {
		return c.delegate.WatchWidgets(ctx)
	}
	out := make(chan Widget)
	close(out)
	return out
}
```

Validation note: keep validation and write behavior deterministic so migration tests can assert exact failure modes.

## Verification Expectations

Any migration/deprecation or backend-extension change should run:

- `go test ./...`
- `npm --prefix frontend run check`
- `npm --prefix frontend run build`
- `mise run ci:act`

If `mise run ci:act` fails for known environment-level docs prerequisites, log the failure explicitly and confirm Go/frontend gates remain green.
