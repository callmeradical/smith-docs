# ADR-0032: Implement Go Acceptance Test Harness

## Status
Accepted

## Context
Structural validation relied on a 562-line bash script (`validate-acceptance.sh`). End-to-end tests were shell wrappers around single `go test` calls. Both were fragile, difficult to maintain, and produced poor failure diagnostics.

## Decision
Replace bash-based validation with Go tests in `test/acceptance/` using testify:

- **33 structural subtests** covering file existence and pattern matching.
- **Tool-gated tests** for helm, docker, and go build that skip gracefully when tools are unavailable.
- E2e shell wrappers deleted; their logic is inlined into mise tasks.
- BDD scenarios use godog for behavior-driven acceptance criteria.

## Consequences
- `mise run test:acceptance:validate` is the single entry point for structural validation.
- All 33 structural tests passing in CI alongside unit tests.
- The legacy bash script is deprecated and no longer executed.
- Test failures produce clear, per-subtest diagnostics instead of opaque shell errors.
