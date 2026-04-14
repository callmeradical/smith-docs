# Issue Type Execution Flows

This folder documents how each normalized issue type moves through Smith's execution lifecycle.

Execution lifecycle actions:

- `review-request`
- `request-review` (alias: `review-request`)
- `review`
- `refine`
- `ready`
- `run`

Transition and enforcement reference:

- [Lifecycle Transition Rules](./lifecycle-transitions.md)
- [Disposition Command and Prompt Profiles](./disposition-command-profiles.md)
- [Execution Model Changes (2026-04)](./execution-model-changes.md)

Issue types:

- [Bug Fix](./bug-fix.md)
- [Feature](./feature.md)
- [PRD](./prd.md)
- [User Story](./user-story.md)
- [Refactor](./refactor.md)
- [Task](./task.md)
- [Chore](./chore.md)
- [Other](./other.md)

Notes:

- All flows eventually route through `reconcileGitHubIssueEvent` and `reconcileGitHubIssueLabel` in `cmd/smith-api/handlers_ingress_external.go`.
- `SMITH_ISSUE_PROVIDER_COMMAND_INVOCATION_ONLY=true` switches webhook invocation to slash-command intent (`/smith ...`) and disables label-triggered webhook dispatch.
- PRD is the only type with specialized `refine` behavior (`github_issue_refine`) and stronger `review-request` auto-edit/refine branching.
- Task, chore, and other share the same runtime execution behavior.
