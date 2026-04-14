# Smith Task Workflow Parity Plan

This document tracks Smith-native task workflow parity against td-style ergonomics while staying API/store-backed for automation.

## Gap List (Current vs Target)

| Capability | Current in `smith task` | Target |
|---|---|---|
| Session visibility | `usage`, `current` | Keep and tighten output consistency |
| Task queue selection | `next`, `start` | Keep with project-aware prioritization |
| Review queue helper | `review`, `approve` existed, queue helper missing | Add `reviewable` list helper for reviewer workflow |
| Multi-issue work session grouping | Missing | Add lightweight grouping (`ws`-style) |
| Structured handoff richness | `handoff --done/--remaining` | Add decision/uncertainty fields for better cross-session continuity |

## Prioritized Milestones

1. M1: Review queue parity (completed in this slice)
- Add `smith task reviewable [--project-id <id>] [--limit N]`
- Sort by priority then age for predictable reviewer queue

2. M2: Work-session grouping
- Add `smith task ws start|tag|log|handoff`
- Persist shared context across related tasks

3. M3: Rich handoff schema
- Extend handoff command with `--decision` and `--uncertain`
- Improve resumability and auditability

## Recommended Smith-Native Workflow

1. Start/refresh session:
- `smith task usage --new-session`

2. Pick execution work:
- `smith task next --project-id <project>`
- `smith task start <task-id>`

3. Execute and log:
- `smith task log <task-id> "<what changed>"`

4. Submit handoff:
- `smith task handoff <task-id> --done "..." --remaining "..."`
- `smith task review <task-id>`

5. Reviewer queue:
- `smith task reviewable --project-id <project>`
- `smith task approve <task-id>`

## Notes

- `cmd/task` remains a compatibility path for existing automation.
- `smith task` is the preferred first-class entrypoint.
