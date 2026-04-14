# Issue Execution Model Changes (2026-04)

This document explains how Smith issue execution behavior changed with the newer task/disposition/prompt-template model, and what those changes imply for operators, project owners, and runtime behavior.

## Scope

This is a cross-cutting delta guide for:

- `td-29f5cc` (embedded canonical guardrails/context references)
- `td-6ed6f8` (embedded build prompt template + strict renderer)
- `td-1189a0` (build prompt contract alignment to Ralph semantics, Smith-safe)
- `td-79a7e6` (task workflow parity slices and workflow guidance)
- `td-d70740` (`smith task` first-class CLI surface)

## Old vs New (At a Glance)

| Area | Previous behavior | Current behavior |
|---|---|---|
| Execution driver | Mostly issue-type flow docs + runtime logic | Issue-type flow remains, but runtime guidance is now strongly disposition/task-driven |
| Build prompt source | Primarily assembled from inline Go string blocks | Markdown template embedded in binary and rendered with strict placeholder binding |
| Prompt contract safety | Missing fields could silently degrade prompt quality | Unresolved placeholders fail rendering fast (`prompt template unresolved placeholders`) |
| Guardrails/context references | Runtime files could be seeded from inline constants | Canonical markdown references are embedded templates and materialized each loop |
| Task orchestration surface | Standalone `task` binary primarily | `smith task` promoted to first-class command group; standalone remains compatibility path |
| Review queue ergonomics | No explicit review queue helper in Smith CLI | `smith task reviewable` adds reviewer-focused queue helper |
| Disposition guidance in runtime | Limited/implicit in many paths | Explicit disposition metadata and profile guidance injected into build prompt |

## What Stayed the Same

- Lifecycle state transitions (`review`, `refine`, `ready`, `in-progress`) and ready-state run enforcement are still authoritative.
- Per-issue-type behavior docs in this folder (`bug-fix.md`, `feature.md`, etc.) still describe normalized type intent.
- Reconcile/ingress architecture still routes through `smith-api` transition and policy logic.

## What Changed in Runtime Behavior

## 0) Optional Command-Only Issue Provider Invocation Mode

When `SMITH_ISSUE_PROVIDER_COMMAND_INVOCATION_ONLY=true`:

- Smith ignores label-based webhook invocation (`smith:run`, `smith:review-request`, etc.) for direct GitHub issue webhooks.
- Execution intent must come from issue comments:
  - `/smith preflight`
  - `/smith run`
  - `/smith review`
- Direct GitHub issue ingest (`/v1/ingress/github/issues`) is rejected with an explicit policy response.
- CLI pathways that ingest issue provider payloads (`--from-issue-provider`, `loop ingest-issue-provider`) return guidance and do not dispatch.

Implication:

- Labels become state/classification context rather than the primary invocation trigger when this mode is enabled.

## 1) Prompt Contract Became Template-Backed and Strict

- Build prompt now lives in `internal/cli/replica/templates/build_prompt.md.tmpl`.
- Replica renders this template using explicit placeholder bindings.
- Any unresolved placeholder is treated as a hard error and loop cannot proceed with a partial contract.

Implication:

- Prompt regressions are now caught as renderer failures rather than becoming silent behavior drift.

## 2) Canonical Loop References Are Embedded and Materialized

- Guardrails and context references are embedded from:
  - `internal/cli/replica/templates/loop/guardrails.md`
  - `internal/cli/replica/templates/loop/references/GUARDRAILS.md`
  - `internal/cli/replica/templates/loop/references/CONTEXT_ENGINEERING.md`
- Loop startup materializes these into `.smith/loop/...` reference files.

Implication:

- Runtime context artifacts are now versioned with code, deterministic per release, and auditable.

## 3) Build Prompt Contract Sections Are Explicitly Enforced

The prompt contract now guarantees explicit sections/order for:

- Paths and runtime artifacts
- Non-negotiable rules
- Ordered task sequence
- Loop behavior notes
- Iteration gates
- Quality gates
- Progress entry requirements
- Completion signal
- Full context (when provided)

Implication:

- Better repeatability across iterations and stronger guardrails against scope drift.

## 4) Selected-Story and Progress Semantics Are Explicit

- Prompt requires selected-story scope to be explicit (ID/title/criteria where available).
- Progress-entry requirements now mandate iteration/run details and verification outcomes.

Implication:

- More reliable handoff/resume behavior and clearer audit trail across retries/autofix loops.

## 5) Task Workflow Is Now First-Class in Smith CLI

`smith task` now provides:

- `usage`, `add`, `list`, `next`, `reviewable`, `start`, `log`, `handoff`, `review`, `approve`, `current`

Compatibility:

- `cmd/task` remains available as a compatibility path for existing automation.

Implication:

- Operators no longer need to pivot to a separate binary for core task lifecycle operations.

## 6) Review Queue Parity Slice Added

- `smith task reviewable` provides reviewer queue visibility and ordering ergonomics.

Implication:

- Review-stage throughput and consistency improve without requiring external queue tooling.

## Operational Implications

## For Operators

- Use `smith task` as the default workflow entrypoint for execution and review lifecycle.
- Expect stricter failures if prompt templates are malformed or bindings are incomplete.

## For Project Owners

- Disposition profile quality now has direct runtime impact because guidance is injected into build prompt.
- Validation commands remain the active executable command field; other command fields are guidance/hints.

## For Platform Maintainers

- Prompt/reference contract changes should be made in embedded markdown templates, not inline string assembly.
- Template updates should be validated with replica contract tests before release.

## Migration Notes

Use this checklist when updating team docs/runbooks:

1. Keep issue-type docs for lifecycle intent, but reference disposition profile guidance for runtime behavior.
2. Point prompt-contract discussions to template files and renderer tests.
3. Standardize on `smith task ...` commands for human/operator workflows.
4. Keep `cmd/task` only where backward-compatible automation still depends on it.
5. Ensure docs describe strict placeholder failure behavior as expected, not exceptional.

## Known Limits (Current)

- Non-validation disposition command fields are currently prompt hints, not auto-executed runtime command phases.
- Multi-issue work-session grouping (`ws`-style) is documented as a parity milestone but not yet fully implemented.
