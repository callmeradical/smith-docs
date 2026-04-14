# Guardrails for Smith (Signs)

This is a Smith-specific adaptation of Ralph's guardrails/signs pattern.

## What a Guardrail Is in Smith

A guardrail is a short, explicit instruction that prevents a known failure mode during loop execution.

In Smith, guardrails are operational artifacts, not just prose:

- Runtime file: `.smith/loop/guardrails.md`
- Reference file: `.smith/loop/references/GUARDRAILS.md`
- Also persisted as loop reference documents in the state store.

Replica reads these artifacts before implementation and carries them across iterations.

## The Signs Model

Use this structure for every sign:

```markdown
### Sign: [Descriptive Name]
- **Trigger**: When this situation occurs
- **Instruction**: What to do instead
- **Added after**: Which failure/event caused this sign
- **Example**: Optional concrete example
```

## Built-In Smith Baseline Signs

Replica seeds these defaults automatically:

- `Read Before Writing`
  - Trigger: before modifying any file.
  - Instruction: read and understand existing behavior first.
- `Scope Discipline`
  - Trigger: during selected story implementation.
  - Instruction: do not drift outside selected story scope.
- `Test Before Completion`
  - Trigger: before marking complete.
  - Instruction: run quality gates and verify pass.

These are a starting point; teams should append project-specific signs.

## When to Add a New Sign

Add a sign when one of these happens:

1. Same failure pattern appears twice.
2. A subtle or high-cost regression is found.
3. A project convention keeps being violated.
4. A loop flatlines for a preventable reason.

## Smith Signals That Should Trigger Guardrail Updates

| Signal | Typical source | Candidate sign |
|---|---|---|
| Repeated `task-validation-failed` | loop terminal reason + run log | Explicit command order + preflight dependency checks |
| Repeated `issue-build-tests-first-gate-failed` | journal/event stream | Reinforce tests-only first iteration behavior |
| Repeated scope drift across stories | progress log + PRD status diffs | Stronger "single-story only" instruction |
| Repeated Git/auth failures | errors log + activity log | Require auth/remote preflight before edits |
| Repeated autofix metadata failures | parent loop metadata + errors log | Troubleshooting-first workflow sign |

## Sign Lifecycle in Smith

### 1. Create

Add new sign to `.smith/loop/guardrails.md` as soon as a pattern is confirmed.

### 2. Apply

Ensure the sign is visible in current and subsequent loop iterations.

### 3. Verify

Track whether the triggering failure reason declines over next runs.

### 4. Refine or Retire

- Refine if still triggering (make trigger/instruction more specific).
- Retire only when failure is structurally eliminated (code, policy, or automation fix).

## Good vs Bad Signs

### Good

- Specific trigger.
- Observable action.
- Testable outcome.

Example:

```markdown
### Sign: Validate Story Boundaries Before Edit
- **Trigger**: Before implementing any code for a PRD story loop
- **Instruction**: Confirm `prd_story_id` and only edit files needed for that story's acceptance criteria
- **Added after**: Repeated cross-story drift in kaleidoscope loops
```

### Bad

- Vague wording like "be careful".
- No trigger condition.
- Not tied to any observed failure.

## Integration Points in Smith

Use guardrails with these controls:

- Task contracts: objective, acceptance criteria, validation commands.
- Disposition profiles: disposition-specific prompt guidance and validation commands.
- Iteration policy: max-iterations and enforcement.
- Autofix loops: focused troubleshooting when primary loops flatline.

Guardrails should complement these controls, not replace them.

## Guardrails Enforcement in Replica

### Loop Blocking with `guardrails-missing`

Before the implementation stage begins, the replica checks whether guardrails are present via `guardrailsPresent()`. If no guardrails are found from any source, the loop is immediately flatlined with reason `guardrails-missing`:

```go
if !guardrailsPresent(workspace, references) {
    // ... journal entry logged ...
    return model.LoopStateFlatline, "guardrails-missing", nil
}
```

The journal entry logged is:

> loop blocked: no guardrails found. Add a guardrails field to the Smithfile or commit GUARDRAILS.md to the repo root.

This gate runs after planning completes and before implementation iterations begin. Loops that flatline with `guardrails-missing` must have guardrails added before they can proceed.

### The `guardrailsPresent()` Check

Source: `internal/cli/replica/main.go`

The function checks two sources in order:

1. **Smithfile-derived project guardrails**: If `refs.ProjectGuardrailsPath` is non-empty and the file exists with non-zero size (materialized from the Smithfile `guardrails` field to `.smith/loop/project-guardrails.md`).
2. **Repository-root GUARDRAILS.md**: If `<workspace>/GUARDRAILS.md` exists with non-zero size.

If either source provides guardrails, the check passes. The loop's own template guardrails (`.smith/loop/guardrails.md`) are the baseline signs seeded by replica and are not sufficient on their own to pass this gate -- project-specific or repo-level guardrails are required.

### Smithfile `guardrails` Field

The `guardrails` field in the Smithfile is a free-form string (typically Markdown) that is materialized to `.smith/loop/project-guardrails.md` during the `materializeSmithfileBuildArtifacts` step in `prepareLoopReferences`:

```yaml
# Smithfile
version: 1
guardrails: |
  ### Sign: Validate Story Boundaries Before Edit
  - **Trigger**: Before implementing any code for a PRD story loop
  - **Instruction**: Confirm prd_story_id and only edit files needed for that story
  - **Added after**: Repeated cross-story drift in loops
```

The materialized guardrails path is then injected into the build prompt template as `PROJECT_GUARDRAILS_PATH`.

### Guardrails Warning at Repo Attachment

When a repository is attached to a project (via GitHub App), the attachment handler checks for guardrails presence. If neither the Smithfile `guardrails` field nor a `GUARDRAILS.md` file is found in the repository, a warning is returned:

> Repository has no guardrails. Add a guardrails field to the Smithfile or commit a GUARDRAILS.md to the repo root. Loops will be blocked until guardrails are present.

This provides early feedback before any loop execution is attempted.

## Suggested Team Workflow

1. After every flatline/repeated failure, classify root cause.
2. Decide whether this is policy, code, or guardrail gap.
3. If guardrail gap, add/update sign in guardrails artifact.
4. Re-run with same task scope and compare terminal reasons.
5. Promote proven signs into project defaults/documentation.

## Minimal Smith Guardrails Template

```markdown
# Loop Guardrails

### Sign: Read Before Writing
- **Trigger**: Before modifying any file
- **Instruction**: Read and understand existing behavior first
- **Added after**: Baseline workflow requirement

### Sign: Scope Discipline
- **Trigger**: During implementation of a selected story
- **Instruction**: Implement only selected story scope; do not drift
- **Added after**: Repeated multi-story drift during loops

### Sign: Test Before Completion
- **Trigger**: Before marking story complete
- **Instruction**: Execute all quality-gate commands and verify pass
- **Added after**: Validation regressions in autonomous runs
```
