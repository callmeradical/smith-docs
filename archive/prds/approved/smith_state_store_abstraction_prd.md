# PRD: State Store Abstraction with Focused Contracts

## Summary

Refactor Smith's storage layer from a monolithic `StateStore` interface into focused, narrowly-scoped contracts: `TransitionEngine` for loop lifecycle state transitions and `Collection[T]` for typed secondary entities (documents, tasks). Provide a compatibility adapter for incremental migration.

## Background

The original `StateStore` interface exposed 38+ methods covering loop state, documents, tasks, journal entries, audit records, and watches. Every consumer depended on the full interface even when using only 2-3 methods. This made testing difficult (broad mocks), created hidden coupling, and blocked storage backend extensibility.

## Deliverables

### Focused Storage Contracts (`internal/source/store/contracts`)
- `TransitionEngine` — atomic loop lifecycle state transitions with journal + audit side effects
- `Collection[T]` — typed CRUD + watch operations for secondary entities
- `StateSnapshot` DTO with loop state, timestamp, and revision
- Package-level documentation defining abstraction boundaries

### TransitionEngine Implementation
- Adapter `NewTransitionEngine(stateStore)` wrapping existing etcd store
- Atomic `transitionAtomically()` using etcd compare-and-swap transactions
- Single transaction writes: state + journal entry + audit record
- In-memory implementation with test failure injection hooks

### Typed Collections
- `NewDocumentCollection` and `NewTaskCollection` adapters
- Task contract validation (`ErrTaskValidation`) for status/outcome constraints
- Backend watch support (`WatchTaskContracts`) for etcd and in-memory stores

### Compatibility Adapter
- `NewLegacyStateStoreAdapter` routing supported methods to focused contracts
- Explicit `ErrLegacyAdapterUnsupported` errors with migration guidance
- Deprecated markers on all legacy methods

### Call Site Migration
- Loop lifecycle handlers (pause, resume, cancel) migrated to `TransitionEngine`
- gRPC override transitions migrated to `TransitionEngine`
- Core failure transitions (`HandleIntent`) migrated to `TransitionEngine`
- Task handlers migrated to `Collection[TaskContract]`
- Document handlers migrated to `Collection[Document]`

### Migration Guard Tests
- AST-based guard tests preventing migrated packages from importing `StateStore`
- Test-double guard preventing broad mock regression
- Regression tests for transition consistency and watcher fallback

## User Stories

### US-001: Define focused storage contracts and migration plan
As a developer, I want narrowly-scoped TransitionEngine and Collection[T] contracts with package documentation, so that storage consumers depend only on the methods they use.

### US-002: Implement TransitionEngine on current etcd-backed store
As a developer, I want an atomic TransitionEngine that writes state, journal, and audit in a single etcd compare-and-swap transaction, so that loop lifecycle transitions are consistent and rollback-safe.

### US-003: Implement typed collections for documents and tasks
As a developer, I want typed Document and Task collection adapters with contract validation and watch support, so that secondary entity access is type-safe and observable.

### US-004: Add compatibility adapter for legacy StateStore consumers
As a developer, I want a LegacyStateStoreAdapter that routes supported methods to focused contracts and returns explicit unsupported errors, so that existing callers migrate incrementally without breaking.

### US-005: Migrate core loop transition call sites to TransitionEngine
As a developer, I want loop lifecycle handlers, gRPC overrides, and core failure transitions routed through TransitionEngine, so that state mutations use the focused contract instead of the monolithic interface.

### US-006: Migrate document and task call sites to typed collections
As a developer, I want task and document handlers migrated to Collection[T] usage, so that API call sites no longer depend on the full StateStore interface.

### US-007: Harden tests and remove broad mocks from migrated packages
As a developer, I want guard tests that prevent migrated packages from embedding StateStore or using broad mocks, so that migration regressions are caught in CI.

### US-008: Finalize cleanup, docs, and deprecation path
As a developer, I want finalized migration documentation and deprecation markers, so that the team has a clear path to fully remove the legacy StateStore interface.

## Acceptance Criteria

- Atomic transitions write state + journal + audit in a single etcd transaction
- Invalid state transitions return deterministic errors matching prior behavior
- Legacy adapter routes all supported methods without behavioral change
- Legacy adapter returns explicit unsupported error for unmapped methods
- All migrated call sites use focused contracts — no direct `StateStore` imports
- Guard tests fail CI if a migrated package regresses to broad interface

## Key Files

- `internal/source/store/contracts/interfaces.go`
- `internal/source/store/transition_engine.go`
- `internal/source/store/etcd_transition_engine.go`
- `internal/source/store/collections.go`
- `internal/source/store/legacy_state_store_adapter.go`
- `cmd/smith-api/handlers_loops_lifecycle.go`
- `cmd/smith-core/core_state_intent.go`
- `cmd/smith-api/handlers_tasks_documents.go`
- `docs/state-store-abstraction-and-deprecation.md`
- `docs/state-store-migration-order.md`

## Status

Implemented. Delivered by ralph runs `20260328-205858`, `20260329-001758`, `20260329-005300` (8 iterations across 3 runs).
