# ADR-0026: Extract Web Console to Independent Repository

## Status
Accepted

## Context
The SvelteKit console was tightly coupled in the smith monorepo but had no
shared code with the Go backend — only an HTTP API boundary. Independent
iteration, deployment, and CI were blocked by the monorepo structure.

## Decision
Extract `frontend/`, the console Dockerfile, and the console Helm chart to
`callmeradical/smith-console`. The smith repo retains only backend services.
The console communicates with the API exclusively via `SMITH_API_BASE_URL`.

## Consequences
- Separate CI pipelines for backend and console.
- Independent release cadence for each repository.
- One Helm chart per repo instead of a combined chart.
- Ingress must route `/api` to smith-api and `/` to smith-console.

## Supersedes

- Partially supersedes ADR-0013 (frontend location; Svelte 5 decision remains valid in new repo).
