# ADR 0013: Migrate Operator Frontend to Svelte 5

- Status: Superseded
- Date: 2026-03-10
- Related commits: `f884288`, `a09c7dd`

## Context

The prior console implementation was limiting iteration speed for chat/documents/operator UX and had accumulated complexity in routing and UI logic.

## Decision

Adopt a Svelte 5 frontend architecture under `frontend/` and retire the legacy console path.

- Frontend source of truth moves to `frontend/`.
- Legacy console implementation is removed after migration.
- Operator UI evolution continues on Svelte component boundaries.

## Consequences

- Frontend iteration and testing are more consistent with modern toolchain workflows.
- UI architecture is clearer for subsequent chat/documents features.
- Build/test/deploy contracts now depend on the Svelte/Vite frontend pipeline.

## Related ADRs

- ADR-0007
- ADR-0008
- ADR-0015
