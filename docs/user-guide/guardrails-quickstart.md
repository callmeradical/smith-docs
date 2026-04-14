# Guardrails Quickstart

Guardrails are mandatory safety constraints that tell a smith agent what it must and must not do while working in your repository. Without them, smith will refuse to run any loops.

## What Guardrails Are

When smith dispatches an autonomous loop, the agent operates with real write access to your code, tests, and git history. Guardrails are plain-text rules that constrain that behavior before the agent touches a single file.

A guardrail is a trigger-and-instruction pair: given a situation, always or never do something specific. Examples:

- "Before modifying any file, read and understand existing behavior first."
- "Never modify files under `vendor/`."
- "Always run tests before committing."

Smith surfaces these rules to the agent at the start of every loop. The agent is expected to follow them throughout execution.

## Two Ways to Add Guardrails

### Option 1: Smithfile `guardrails` field (recommended)

Add a `guardrails` block to your `Smithfile` at the repo root. The value is a freeform YAML string — write one rule per line:

```yaml
version: 1
runtime:
  image: ghcr.io/your-org/smith-runtime:latest
guardrails: |
  - Always run the test suite before marking a story complete.
  - Never modify generated files under pkg/gen/ or api/openapi/.
  - Use conventional commit format: feat, fix, chore, docs, refactor.
  - Do not add new dependencies without a comment explaining why.
```

### Option 2: `GUARDRAILS.md` at the repo root

Commit a `GUARDRAILS.md` file. Smith accepts any non-empty file at this path. You can use it for longer, structured rules or to track provenance for each constraint:

```markdown
## SIGN #1
**Trigger:** Before modifying any file
**Instruction:** Read and understand existing behavior first.

## SIGN #2
**Trigger:** Before marking a story complete
**Instruction:** Run all quality-gate commands and verify they pass.
```

Smith checks for both sources. If either is present and non-empty, the guardrails gate passes.

## What Happens Without Guardrails

If smith cannot find guardrails when a loop is about to enter the implementation phase, it blocks the loop immediately with the terminal state `guardrails-missing`. The loop does not run. No code is written.

The loop journal records:

> loop blocked: no guardrails found. Add a guardrails field to the Smithfile or commit GUARDRAILS.md to the repo root.

In addition, when you first attach a repository via the GitHub App and smith detects no guardrails, it opens a GitHub issue titled **"smith: guardrails missing — loops will be blocked"** with instructions for resolving it. Loops remain blocked until guardrails are present and the next loop attempt is dispatched.

## Example Guardrails by Project Type

### Go backend

```
- Always run `go test ./...` before committing.
- Never add `//nolint` directives without a comment explaining the false positive.
- Never add new packages without a corresponding test file.
- Use the existing error wrapping pattern: fmt.Errorf("context: %w", err).
- Never hardcode secrets or API keys in source files.
```

### Node.js frontend

```
- Always run `npm test` and `npm run lint` before committing.
- Never install new dependencies without updating the lock file.
- Never modify auto-generated files under src/generated/.
- Use conventional commit format for all commits.
- Do not add inline styles; use the design system tokens.
```

### Python ML / data

```
- Always pin dependency versions in requirements.txt.
- Never commit notebook output or large data files.
- Always add a docstring to new public functions.
- Run `ruff check .` and `mypy .` before marking work complete.
- Never modify training data in place; write results to a new versioned path.
```

## How Guardrails Reach the Agent

When a loop starts, smith materializes guardrails into the loop workspace at `.smith/loop/project-guardrails.md`. This file is included in the context the agent receives at the start of every iteration. The agent sees the rules before it reads any task description or begins planning.

The loop workspace also contains a baseline `guardrails.md` with universal constraints (read before writing, stay in scope, test before completion). Your project guardrails are layered on top and take precedence for anything project-specific.

You do not need to reference the `.smith/` path yourself — smith manages this automatically when it prepares the loop environment.
