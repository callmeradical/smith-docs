# ADR-0029: Generated REST Client from Route Catalog

- Status: Accepted
- Date: 2026-03-31

## Context

The smithctl CLI manually constructed HTTP requests for each API endpoint. As the API surface grew, keeping CLI methods in sync with API routes became error-prone. Route additions required matching CLI changes.

## Decision

Generate a typed REST client from the API server's route catalog. `cmd/smith-client-gen` reads route registrations from `bootstrap_servers.go` and emits `routes_catalog_gen.go` in the CLI control package.

- `mise run codegen` regenerates the client from source.
- The generated catalog maps human-readable aliases to API paths.
- `pkg/client/v1` provides the typed HTTP client that the CLI uses.
- CLI commands reference routes by alias, not hardcoded paths.

## Consequences

- New API routes automatically appear in the CLI after regeneration.
- Route path changes are caught at generation time, not runtime.
- CLI test coverage validates against the generated catalog, not stale strings.
- One `mise run codegen` step keeps CLI and API in sync.
