# Disposition Command and Prompt Profiles

Generated from source inspection on 2026-04-01.

## Summary

Smith now carries a typed `disposition` with each task/loop and resolves a per-disposition profile in replica.

- Disposition values: `bugfix`, `feature`, `refactor`, `chore`, `autofix`, `research`, `other`.
- Disposition can come from task contract or loop metadata.
- Profile layering is supported (built-in -> project -> loop -> task).
- Today, `validate_commands` is actively executed, and prompt/command guidance fields are injected into the runtime build prompt.

## How Disposition Is Determined (GitHub Run Path)

| Priority | Source | Format | Notes |
|---|---|---|---|
| 1 | Issue body directive | `disposition: <value>` or `smith disposition: <value>` | Last matching directive in body wins. |
| 2 | Issue label directive | `smith:disposition:<value>` | Checked when no body directive resolves. |
| 3 | Inference | Issue type/title/body heuristics | Used when no explicit directive exists. |

Additional run gating behavior:

| Condition | Behavior |
|---|---|
| No disposition yet | 10-minute grace window starts on first run attempt. |
| Still missing during grace window | Run is rejected with reason `disposition-grace-window-active`. |
| Still missing after grace window | Run is rejected with reason `disposition-needs-clarification` and label `smith:needs-clarification` is added. |
| `disposition=other` without note | Treated as unresolved for run dispatch (requires note). |

When a run is accepted, API writes metadata keys including:

- `task_disposition`
- `task_disposition_source`
- `disposition`
- `task_disposition_note` (when present)
- `disposition_note` (when present)
- `project_disposition_profiles_json` (if project defines profiles)

## Profile Resolution and Override Order (Replica)

| Layer | Source | Override Behavior |
|---|---|---|
| 1 | Built-in profile (`builtInDispositionProfile`) | Base defaults. |
| 2 | Project profile (`project_disposition_profiles_json`) | Replaces only non-empty fields. |
| 3 | Loop override (`loop_disposition_profile_json` or `disposition_profile_json`) | Replaces only non-empty fields. |
| 4 | Task override (`task.metadata.disposition_profile_json`) | Replaces only non-empty fields. |

Resolved identifiers recorded in runtime metadata:

- `task_disposition`
- `task_disposition_source` as `<task|loop>:<built_in|project|loop|task>`
- `task_disposition_recipe_id` as `<disposition>.<profile_source>`

## Built-In Prompt/Command Matrix by Disposition

Built-in profiles define prompts (and no built-in commands).

| Disposition | Diagnose Prompts | Implement Prompts | Validate Commands |
|---|---|---|---|
| `bugfix` | `Summarize the failure mode and likely root cause before edits.` | `Use tests-first red/green workflow and keep scope limited to the stated objective.`; `Prioritize reproducing and fixing the bug with minimal surface-area change.` | None by default |
| `feature` | `Summarize the failure mode and likely root cause before edits.` | `Use tests-first red/green workflow and keep scope limited to the stated objective.`; `Deliver the requested feature end-to-end with acceptance criteria coverage.` | None by default |
| `refactor` | `Summarize the failure mode and likely root cause before edits.` | `Use tests-first red/green workflow and keep scope limited to the stated objective.`; `Preserve behavior while improving structure and maintainability.` | None by default |
| `chore` | `Summarize the failure mode and likely root cause before edits.` | `Use tests-first red/green workflow and keep scope limited to the stated objective.` | None by default |
| `autofix` | `Summarize the failure mode and likely root cause before edits.`; `Use parent-loop journal/error context to repair failed metadata or runtime assumptions.` | `Use tests-first red/green workflow and keep scope limited to the stated objective.` | None by default |
| `research` | `Summarize the failure mode and likely root cause before edits.` | `Use tests-first red/green workflow and keep scope limited to the stated objective.`; `Document findings and tradeoffs before broad code changes.` | None by default |
| `other` | `Summarize the failure mode and likely root cause before edits.` | `Use tests-first red/green workflow and keep scope limited to the stated objective.` | None by default |

## Which Profile Fields Are Active Today

| Profile Field | Supported in schema | Resolved/merged | Actively executed today |
|---|---|---|---|
| `diagnose_commands` | Yes | Yes | Injected as runtime command hints (not auto-executed) |
| `implement_commands` | Yes | Yes | Injected as runtime command hints (not auto-executed) |
| `validate_commands` | Yes | Yes | Yes (overrides loop validation command list, also shown in command hints) |
| `handoff_commands` | Yes | Yes | Injected as runtime command hints (not auto-executed) |
| `diagnose_prompts` | Yes | Yes | Injected into runtime build prompt |
| `implement_prompts` | Yes | Yes | Injected into runtime build prompt |
| `validate_prompts` | Yes | Yes | Injected into runtime build prompt |
| `handoff_prompts` | Yes | Yes | Injected into runtime build prompt |

## Project Configuration Example

`POST /v1/projects` (or update existing project) with `disposition_profiles`:

```json
{
  "id": "proj-kaleidoscope",
  "name": "Kaleidoscope",
  "repo_url": "https://github.com/acme/kaleidoscope",
  "disposition_profiles": {
    "bugfix": {
      "validate_commands": [
        "go test ./...",
        "npm --prefix frontend run test"
      ],
      "implement_prompts": [
        "Fix only the minimal surface area needed for the failing path."
      ]
    },
    "autofix": {
      "diagnose_prompts": [
        "Start from prior loop failure metadata and repair the root cause first."
      ],
      "validate_commands": [
        "go test ./internal/source/..."
      ]
    }
  }
}
```

Validation rules:

- Disposition keys must normalize to supported values.
- At least one profile must be present if `disposition_profiles` is provided.
- Each provided profile must have at least one non-empty command or prompt field.

## Current Gap

Disposition guidance is now injected into `buildIssueBuildPrompt(...)`. Remaining gap: non-validation command fields (`diagnose_commands`, `implement_commands`, `handoff_commands`) are advisory hints in the prompt and are not auto-run by the replica runtime.
