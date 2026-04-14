# ADR-0029: Standardize Go Linting with golangci-lint v2

## Status
Accepted

## Context
golangci-lint v1.64.8 was pinned with only revive enabled — paying the cost of
a full linter framework for a single cosmetic rule. Real bugs were not being
caught by CI.

## Decision
Upgrade to golangci-lint v2.11.4. Enable errcheck, govet, ineffassign, revive,
staticcheck, and unused. Fix all existing violations. Migrate the configuration
file to the v2 format.

## Consequences
- 39 issues fixed: 21 unused code removals, 4 dead assignment corrections,
  14 staticcheck improvements.
- `fake.NewSimpleClientset` migrated to `fake.NewClientset` across all test
  files.
- CI now catches real bugs (unchecked errors, dead code, static analysis
  violations) on every push.
