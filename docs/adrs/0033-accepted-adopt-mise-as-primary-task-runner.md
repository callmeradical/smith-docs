# ADR-0028: Adopt Mise as Primary Task Runner

## Status
Accepted

## Context
The Makefile was the original task runner but duplicated logic already present
in `mise.toml` tasks. mise already managed Go, Node, and golangci-lint
runtimes, so maintaining two task entry points created confusion and drift.

## Decision
Delete the Makefile. `mise.toml` is the single task runner for build, test,
lint, deploy, doctor, bootstrap, and all CI hooks. Shell scripts are inlined
as mise tasks where possible.

## Consequences
- `mise run` is the universal entry point for all project tasks.
- 14 standalone shell scripts deleted and inlined into mise tasks.
- Pre-commit and pre-push hooks call mise tasks directly.
- CI workflows use `mise run` or `mise exec` instead of `make`.
