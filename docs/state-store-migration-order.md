# State Store Partition Migration Order

This plan sequences package migration from `store.StateStore` toward focused contracts to avoid circular dependencies during the refactor.

For abstraction boundaries, compatibility adapter lifecycle, and the full deprecated-method migration matrix, see:

- `docs/state-store-abstraction-and-deprecation.md`

## Order

1. `internal/source/reconcile`
   - Depends only on lifecycle transitions; migrated first to `store/contracts.TransitionEngine`.
   - This keeps domain logic free of storage backend details.
2. `internal/source/core`
   - Consume transition/state-read contracts after reconcile is stable.
   - Keeps controller logic independent of `store` implementation.
3. `cmd/smith-core`
   - Wire adapters from `store.StateStore` to focused contracts.
   - Command package remains integration-only and does not leak broad interfaces back into domain packages.
4. `cmd/smith-api` lifecycle handlers
   - Move loop lifecycle flows to `TransitionEngine`.
   - Keep API handlers independent from non-lifecycle store concerns.
5. Document/task packages on `Collection[T]`
   - Migrate `documents` and `tasks` call sites to typed collections.
   - Keep storage typing consistent without widening lifecycle interfaces.

## Guard Against Regression

- `internal/source/store/contracts/migration_guard_test.go` fails if migrated packages import `smith/internal/source/store` directly.
- New migrations should update that guard list as each package is moved to focused contracts.
- Deprecated `StateStore` methods must be migrated using the documented replacement paths in `docs/state-store-abstraction-and-deprecation.md`.
