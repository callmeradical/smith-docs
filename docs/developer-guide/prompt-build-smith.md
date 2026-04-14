# Build Prompt for Smith

This document is the Smith adaptation of Ralph's `PROMPT_build.md`.

## Purpose

Define a stable, repeatable build prompt contract for `smith replica run` so each iteration stays:

- single-story scoped,
- guardrail-aware,
- verification-driven,
- and progress-log complete.

## Runtime Source of Truth

Prompt generation is implemented in:

- `internal/cli/replica/main.go` -> `buildIssueBuildPrompt(...)`
- `internal/cli/replica/build_prompt_template.go` -> strict placeholder renderer
- `internal/cli/replica/templates/build_prompt.md.tmpl` -> embedded markdown contract template

Loop reference artifacts injected into the prompt:

- `.smith/loop/guardrails.md`
- `.smith/loop/references/GUARDRAILS.md`
- `.smith/loop/references/CONTEXT_ENGINEERING.md`
- `.smith/loop/errors.log`
- `.smith/loop/activity.log`
- `.smith/loop/progress.md`
- `.smith/loop/run.log`
- `.smith/loop/run-summary.md`

## Ralph Placeholder Mapping to Smith

| Ralph placeholder | Smith equivalent |
|---|---|
| `{{PRD_PATH}}` | Runtime `prdPath` |
| `{{AGENTS_PATH}}` | `<repo-root>/AGENTS.md` (optional) |
| `{{PROGRESS_PATH}}` | `refs.ProgressPath` |
| `{{GUARDRAILS_PATH}}` | `refs.GuardrailsPath` |
| `{{GUARDRAILS_REF}}` | `refs.GuardrailsRefPath` |
| `{{CONTEXT_REF}}` | `refs.ContextRefPath` |
| `{{ERRORS_LOG_PATH}}` | `refs.ErrorsLogPath` |
| `{{ACTIVITY_LOG_PATH}}` | `refs.ActivityLogPath` |
| `{{ACTIVITY_CMD}}` | `refs.ActivityCmdPath` |
| `{{NO_COMMIT}}` | `refs.NoCommit` |
| `{{REPO_ROOT}}` | `workspaceRootFromPath(prdPath)` |
| `{{RUN_ID}}` | `refs.RunID` |
| `{{ITERATION}}` | Current iteration counter |
| `{{RUN_LOG_PATH}}` | `refs.RunLogPath` |
| `{{RUN_META_PATH}}` | `refs.RunSummaryPath` |
| `{{QUALITY_GATES}}` | `validationCommands` |
| `{{STORY_ID}}` | `anomaly.Metadata["prd_story_id"]` |
| `{{STORY_TITLE}}` | `anomaly.Metadata["prd_story_title"]` |

## Smith-Specific Differences from Ralph

1. PRD status updates are expected in-loop.
- Smith currently expects story progress/status in PRD JSON to move during build iterations.

2. Disposition guidance is injected.
- Resolved disposition recipe adds prompt guidance and command hints.

3. Verification command behavior is split.
- `validate_commands` can override runtime validation command list and is executed.
- Other command fields are advisory hints in prompt.

4. Story completion is still signaled with:
- `<promise>COMPLETE</promise>`

## Prompt Contract Sections

Each Smith build prompt includes:

1. Paths
2. Rules (Non-Negotiable)
3. Ordered Task Steps
4. Loop Behavior Notes
5. Iteration Gate (tests-first or completion)
6. Global Quality Gates
7. Disposition Recipe guidance (when present)
8. Operator Prompt (when provided)
9. Progress Entry Requirements
10. Completion Signal
11. Full issue context JSON (when present)

## Alignment Goal

When we say "align to Ralph PROMPT_build," for Smith this means:

- keep the same intent and operator ergonomics,
- preserve Smith runtime invariants (PRD story progression, loop metadata, disposition pipeline),
- and keep the build prompt deterministic enough for repeated loop iterations.

## Contract Delta Table

| Area | Ralph baseline intent | Smith implementation | Rationale |
|---|---|---|---|
| Prompt source | Markdown contract template | Embedded template `internal/cli/replica/templates/build_prompt.md.tmpl` with strict placeholder binding | Versioned/auditable contract, deterministic rendering, fail fast on missing bindings |
| Story scope enforcement | Work selected story only | Explicit selected-story block (`id/title/criteria`) plus scope rules in non-negotiable section | Prevents cross-story drift in iterative loops |
| Progress semantics | Record progress each iteration | Mandatory progress-entry block with run id, iteration, commands, pass/fail, files changed, learnings | Makes loop history resumable and reviewable across retries |
| Runtime hints | Quality gates and completion signal | Ordered sections: Paths -> Rules -> Ordered Task -> Loop Behavior -> Quality Gates -> Progress -> Completion | Keeps operator ergonomics and machine-checkable structure consistent |
