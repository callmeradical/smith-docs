# Context Engineering for Smith

This is a Smith-specific adaptation of the Ralph context-engineering model.

## Why This Exists

Smith has two separate context systems that can fail independently:

- Human/assistant conversation context (operator + CLI/copilot sessions).
- Runtime execution context inside loops (`smith replica run` and Codex steps).

If either gets polluted, quality drops quickly.

## malloc/free Model in Smith

| Concept | `malloc()` (allocate context) | `free()` equivalent in Smith |
|---|---|---|
| Human operator session | Reading docs, logs, comments, failed attempts, chat history | Start a new conversation/session with a tight prompt |
| Loop execution step | Building prompt content + repo state + PRD/plan context | Next build iteration (new `codex exec` process) |
| Loop lifecycle | Additional journal/audit/events across retries | Start a new loop ID/task contract when scope changes |

Important: model context is not truly freed mid-session. In practice, you reset by starting a new conversation or a new loop.

## Smith Context Layers

| Layer | Ephemeral state | Persistent state |
|---|---|---|
| Chat/operator | Conversation history | Files, git commits, docs, task records |
| Replica iteration | Prompt + runtime process memory | `.smith/loop/*`, PRD/plan files, journal entries |
| Control plane | HTTP request scope | state store records, task contracts, audit trail |

### Files that carry forward loop state

- `.agents/tasks/prd.json`
- `.agents/tasks/implementation-plan.md`
- `.smith/loop/progress.md`
- `.smith/loop/guardrails.md`
- `.smith/loop/errors.log`
- `.smith/loop/activity.log`
- `.smith/loop/run.log`
- `.smith/loop/run-summary.md`

These are the durable handoff surface between fresh model invocations.

## Smith-Specific Failure Modes ("Gutter" Signals)

### Conversation gutter

- You are mixing unrelated changes in one chat (UI, auth, infra, ingestion all together).
- You keep revisiting the same failed explanation without new evidence.
- Proposed fixes stop matching current code.

### Loop/runtime gutter

- Repeated flatline with same terminal reason.
- Iterations complete without story progress (`done` count not moving).
- Repeated validation failures with unchanged diff patterns.
- Autofix loops repeatedly failing on the same metadata/setup problem.

When these appear, reset scope instead of adding more prompt text.

## Best Practices for Smith

1. One objective per loop.
- Use one task contract per concrete outcome.
- If acceptance criteria change materially, create a new task/loop.

2. Keep state in files and contracts, not in chat memory.
- Update PRD, implementation plan, progress log, and task metadata.
- Rely on store-backed journal/handoff for continuity.

3. Use disposition deliberately.
- Set explicit disposition via issue body (`disposition: bugfix`) or label (`smith:disposition:bugfix`).
- Use `disposition_profiles` for project-specific guidance and validation commands.

4. Reset early on scope drift.
- New feature after bugfix? Start a new conversation and usually a new loop.
- Do not keep appending unrelated goals to an old loop.

5. Constrain iteration policy.
- Keep max-iterations finite for normal work.
- Use unbounded (`0`) only for controlled troubleshooting with active monitoring.

6. Prefer deterministic artifacts over narrative summaries.
- Make progress visible in repo files and logs that the next run can parse.

## Fresh-Start Decision Table

| Situation | Action |
|---|---|
| Unrelated new task | New conversation + new loop/task contract |
| Same task, noisy chat history | New conversation, continue same branch/files |
| Loop stuck with repeated flatline reason | Launch dedicated autofix/troubleshooting loop |
| Validation failing but code is progressing | Continue loop, tighten validation commands and guidance |
| PRD/acceptance criteria changed substantially | New task contract and loop from updated PRD |

## Operational Pattern That Works Well

1. Define/confirm objective and acceptance criteria in PRD/task contract.
2. Set explicit disposition (`bugfix`, `feature`, `autofix`, etc.).
3. Run loop with finite iterations.
4. If flatline repeats, branch to autofix loop focused only on the failure cause.
5. Resume feature loop only after runtime/metadata health is restored.

## What Smith Already Does to Reduce Context Pollution

- Build iterations invoke Codex as a fresh process each time (`codex exec ...`).
- Progress is externalized to files and store-backed records.
- Disposition profile resolution layers guidance cleanly:
  - built-in -> project -> loop override -> task override.

## What to Measure

Track these to detect context degradation early:

- Flatline rate per project.
- Repeated terminal reasons per loop family.
- Iterations-to-completion distribution.
- Validation failure recurrence by command.
- Autofix success rate and mean retries.

If these trend worse, reduce scope per loop and increase explicit disposition/profile guidance.
