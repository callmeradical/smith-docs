# README Documentation Link Map

Last updated: 2026-03-27

## Purpose

This map defines the README documentation boundary for the canonical `docs/` tree.

Use this file when updating README links so we do not regress into mixed or broken doc paths.

## Boundary Rules

1. README doc links should target `docs/...` paths only.
2. Keep links scoped to their canonical section (`user-guide/`, `ops/`, `developer-guide/`, `architecture/`).
3. If a README link target does not exist, record it here and create a follow-up task.

## Current README Link Resolution

| README Link | Canonical `docs/` Path | Status | Classification |
| --- | --- | --- | --- |
| `docs/user-guide/smithctl-installation-and-usage.md` | `docs/user-guide/smithctl-installation-and-usage.md` | exists | operator guide |
| `docs/developer-guide/loop-ingress-and-cli.md` | `docs/developer-guide/loop-ingress-and-cli.md` | exists | developer guide |
| `docs/ops/loop-retention-cleanup.md` | `docs/ops/loop-retention-cleanup.md` | exists | ops runbook |
| `docs/user-guide/feature-flags.md` | `docs/user-guide/feature-flags.md` | exists | user/operator guide |
| `docs/ops/environment-variables.md` | `docs/ops/environment-variables.md` | exists | ops reference |
| `docs/documentation-audit-chat-wip.md` | `docs/documentation-audit-chat-wip.md` | exists | audit note |
| `docs/user-guide/contributing.md` | `docs/user-guide/contributing.md` | exists | contributor guide |
| `docs/user-guide/local-dev-make-workflow.md` | `docs/user-guide/local-dev-make-workflow.md` | exists | dev workflow |
| `docs/index.md` | `docs/index.md` | exists | docs index |
| `docs/architecture/technology-stack-and-thanks.md` | `docs/architecture/technology-stack-and-thanks.md` | exists | architecture note |
| `docs/user-guide/prd-authoring-workflow.md` | `docs/user-guide/prd-authoring-workflow.md` | exists | workflow guide |
| `docs/task-contracts-and-feature-capability.md` | n/a | missing | gap (needs authoring or README removal) |

## Public Docs That Should Remain in `docs/`

- `docs/privacy-policy.md`
- `docs/terms-of-service.md`
- `docs/onboarding-activation-visual-delta-audit.md` (if intended for public publication)

## Suggested Maintenance Checklist

- When adding a new README doc link, confirm target exists and is in the correct root.
- Prefer canonical `docs/...` paths directly.
- Re-run this mapping check after major docs moves.
