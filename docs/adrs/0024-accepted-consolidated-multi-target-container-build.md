# ADR 0023: Consolidated Multi-Target Container Build

- Status: Accepted
- Date: 2026-03-27
- Related commits: `pending`

## Context

Service image builds were duplicated across multiple Dockerfiles with repeated Go dependency resolution and compile steps, increasing maintenance cost and CI build overhead.

## Decision

Consolidate Go service image builds into a shared multi-stage, multi-target build strategy while preserving separate runtime images per component.

- Use a single shared Go builder Dockerfile for `api`, `core`, `daemon`, and `chat` targets.
- Keep specialized images (for example `console`, `replica`, `skills`) as separate targets/files where runtime requirements differ.
- Standardize multi-image orchestration through `docker buildx bake` groups for local and CI usage.
- Keep Helm/runtime deployment contracts unchanged (separate deployable images per component).

## Consequences

- CI and local builds benefit from better cache reuse and reduced duplicate compile work.
- Build configuration becomes more centralized and easier to evolve.
- Shared Docker build paths increase blast radius if builder assumptions regress.
- Teams must maintain clear boundaries between shared and specialized runtime images.

## Related ADRs

- ADR-0010
- ADR-0015
- ADR-0017
