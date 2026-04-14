# ADR-0030: Partition State Store into Focused Contracts

## Status
Accepted

## Context
The monolithic StateStore interface had grown to 38+ methods, creating hidden coupling across the codebase. Every consumer depended on the full interface even when using only 2-3 methods. Testing required broad mocks that obscured intent and made refactoring risky.

## Decision
Decompose the StateStore into focused contracts:

- **TransitionEngine** -- handles atomic loop lifecycle transitions with integrated journal and audit trail.
- **Collection[T]** -- provides typed CRUD and watch semantics for documents and tasks.
- **LegacyStateStoreAdapter** -- wraps the new contracts behind the old interface for backward compatibility during migration.

AST-based guard tests prevent regression by verifying that migrated call sites no longer reference the legacy interface directly.

## Consequences
- Loop lifecycle handlers, gRPC overrides, and core failure transitions migrated to TransitionEngine.
- Task and document handlers use typed Collection instances.
- A 38-method migration matrix tracks progress toward full deprecation of the legacy interface.
- See `docs/state-store-abstraction-and-deprecation.md` for the migration plan and status.
