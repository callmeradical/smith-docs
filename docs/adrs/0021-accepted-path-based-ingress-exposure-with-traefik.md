# ADR 0020: Path-Based Ingress Exposure with Traefik

- Status: Accepted
- Date: 2026-03-27
- Related commits: `pending`

## Context

Local and operator workflows have been split between direct service ports (for example `:8080`) and console-proxied routes (for example `:3000/api`), which created recurring callback mismatches and endpoint confusion during onboarding and GitHub integration setup.

## Decision

Adopt a path-based ingress exposure model as the canonical entrypoint, using Traefik as ingress controller in local and cluster environments.

- Route `/` to console.
- Route `/api` to API via the console gateway path contract.
- Route `/chat` to chat through the existing console chat path behavior.
- Standardize callback URLs on `/api/...` paths for OAuth and GitHub App connect flows.
- Keep direct service ports available for low-level debugging, but treat ingress origin as operator default.

## Consequences

- Setup and callback behavior become more predictable with one canonical origin.
- UI, CLI, and integration docs can share the same endpoint contract.
- Ingress/controller health becomes a first-order dependency for local and staging workflows.
- Existing scripts and docs that assume direct `:8080` access require updates or explicit alternatives.

## Related ADRs

- ADR-0003
- ADR-0010
- ADR-0015
