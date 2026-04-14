---
id: live-integration-testing
title: Live Integration Testing Harness
status: draft
doc_type: prd
source_doc: docs/planning/approved/live-integration-testing.md
target_branch: dev
owner: lars
---

# PRD: Live Integration Testing Harness

## Background

### How We Got Here

Smith has grown into a complex system with 9 distinct interaction surfaces: CLI, REST API, SSE streaming, GitHub webhooks, GitHub labels/slash commands, MCP server, Kubernetes orchestration, etcd state, and document storage. A service blueprint exercise cataloged 5 end-user journeys through the system:

1. **GitHub Issue to PR** — A developer labels a GitHub issue; smith validates, plans, executes, and delivers a PR with side effects back to GitHub (labels, comments).
2. **PRD Multi-Story to Consolidated PR** — A PRD is decomposed into stories, each executed as an independent loop, then merged via a consolidation loop.
3. **CLI PRD Generation** — `smith --prd` generates a PRD via AI, ingests it, and triggers execution.
4. **Task Management (td)** — Developers manage work items that bind to loops through a task contract lifecycle.
5. **MCP Tool Integration** — AI agents interact with smith via the Model Context Protocol.

Each journey passes through shared infrastructure: ingress parsing, guardrail evaluation (quotas, budgets, cooldowns), loop state machine (unresolved, running, synced, flatline, cancelled), Kubernetes job dispatch, replica execution, completion protocol (commit, push, PR creation), and side-effect application back to GitHub.

### The Gap

Existing e2e tests are **hermetic simulations**. They use `httptest.NewServer()` and pre-baked git fixture branches to verify internal logic. They never:

- Touch real GitHub (no webhooks, no PRs, no label mutations, no comments)
- Exercise the full webhook-to-execution-to-PR-to-side-effects chain
- Test guardrail rejection flows (quota exceeded, budget blown, cooldown active)
- Test multi-story PRD decomposition through consolidation
- Test slash commands (`/smith run`, `/smith preflight`, `/smith review`)
- Test operator overrides mid-flight (cancel, retry)
- Test SSE streaming correctness
- Test the MCP tool surface
- Test the CLI-to-API orchestration path

The core happy path of loop execution is well-tested internally. What is missing is the **user-facing integration seams** — the round trips where smith talks to real external systems, applies real side effects, and produces real artifacts. These are exactly the paths where bugs are invisible until a user hits them.

### Why qtip

qtip already exists as a scenario evaluation platform designed for exactly this purpose. It decouples test definitions from application code using the "Oracle Pattern" — scenarios live in a separate, read-only repository that agents cannot modify, creating an immutable validation moat. Smith already has a `qtip-manifest.json` declaring its capabilities, interfaces, and environment.

However, qtip currently supports only **single-interaction scenarios** (one request or command per scenario, multiple checks against that evidence). The integration test journeys require **multi-step workflows**: reset repo state, trigger a loop, wait for completion, assert on loop state, assert on GitHub artifacts, clean up. This PRD defines the extensions needed to qtip and smith to support these workflows.

---

## Problem Statement

Smith's end-to-end user journeys — from work ingress through execution to delivered artifacts — have no live integration test coverage. The system's correctness at its boundaries (GitHub webhooks, PR creation, label management, guardrail enforcement, multi-story consolidation) is verified only through mocked unit tests. There is no way to run a scenario that exercises the full chain against real infrastructure and assert on real outcomes.

Additionally, smith has no mechanism to use its own capabilities to improve itself on a recurring basis — a natural dogfooding opportunity that would simultaneously validate the system and produce value.

---

## Solution

Build a live integration testing harness using qtip as the execution engine, a private GitHub repository (`callmeradical/smith-integration`) as the test fixture, and smith's own CLI/API as the interaction surface. Extend qtip to support multi-step scenario workflows. Add `smith loop wait` to the CLI. Define scenarios covering all 6 critical user journeys plus autonomous self-improvement loops that run daily against the smith codebase itself.

The harness runs against the local smith environment (full local stack: etcd + smith-api + smith-core + replica), is triggered manually via mise tasks, and uses Doppler for secret management (`doppler run`).

---

## User Stories

1. As a smith developer, I want to run a scenario that exercises the full GitHub-issue-to-PR path against real infrastructure, so that I can verify the system works end-to-end before shipping changes.

2. As a smith developer, I want to run a scenario that triggers guardrail rejection (quota, budget, cooldown) and asserts that the correct GitHub comment is posted with the rejection reason, so that I can verify policy enforcement works correctly.

3. As a smith developer, I want to run a multi-story PRD scenario that decomposes into N stories, executes each independently, and consolidates the results into a single PR, so that I can verify the consolidation flow works.

4. As a smith developer, I want to run a scenario that tests slash commands (`/smith run`, `/smith preflight`, `/smith review`) by simulating issue comment webhooks and asserting on lifecycle transitions, so that I can verify the interactive GitHub flow.

5. As a smith developer, I want to run a scenario that creates a loop, then cancels it mid-flight via operator override, and asserts the loop reaches the cancelled state with correct audit trail, so that I can verify operator intervention works.

6. As a smith developer, I want to run a scenario that retries a failed loop and asserts on attempt count and eventual success, so that I can verify the retry/reconciliation path.

7. As a smith developer, I want to trigger all integration scenarios with a single mise command (`mise run integration:all`), so that I can validate the full system before a release.

8. As a smith developer, I want to run a single named scenario in isolation (`mise run integration:scenario webhook-to-pr`), so that I can debug a specific journey without running the full suite.

9. As a smith developer, I want `smith loop wait <id>` to block until the loop reaches a terminal state and return the final state with an appropriate exit code, so that scripts and the harness can orchestrate loops without manual polling.

10. As a smith developer, I want `smith loop wait` to support a `--timeout` flag, so that I can fail fast if a loop hangs.

11. As a smith developer, I want each scenario to reset the test repo to a known seed state before running, so that scenarios are idempotent and order-independent.

12. As a smith developer, I want each scenario to clean up its branches and PRs after assertion, so that the test repo does not accumulate garbage.

13. As a smith developer, I want qtip to support multi-step scenarios where each step has its own interaction (CLI command or API call) and checks, executed in order, so that I can model workflows, not just single requests.

14. As a smith developer, I want qtip to support `setup` and `teardown` phases in scenarios that run before and after the main steps, so that I can manage repo state and cleanup declaratively.

15. As a smith developer, I want qtip to support new check types (`loop_state`, `github_pr_exists`, `github_labels_match`, `github_comment_contains`), so that I can assert on smith-specific and GitHub-specific outcomes.

16. As a smith developer, I want a daily self-improvement loop that targets the smith repository, creates a PR with improvements (test coverage, lint fixes, documentation), and enforces safety constraints (must pass CI, PR-only, human-reviewed), so that smith continuously improves itself.

17. As a smith developer, I want self-improvement scenarios to define file-scope constraints (e.g., only `*_test.go` files may be changed), so that autonomous loops cannot accidentally modify production code when the scenario only authorizes test changes.

18. As a smith developer, I want self-improvement PRs to be tagged with a `smith:self-improve` label, so that I can easily filter and review them.

19. As a smith developer, I want the self-improvement runner to skip if there is already an open self-improvement PR awaiting review, so that it does not pile up unreviewed work.

20. As a smith developer, I want all integration secrets (GitHub PAT, API tokens) managed via Doppler and injected at runtime via `doppler run`, so that secrets never appear in config files or environment scripts.

21. As a smith developer, I want integration scenario results to produce a JSON report compatible with qtip's existing output format, so that I can integrate with existing tooling and CI artifact collection.

22. As a smith developer, I want the harness to assert on SSE stream events (loop state transitions, audit entries) as part of multi-step scenarios, so that I can verify real-time streaming works correctly.

23. As a smith developer, I want the harness to assert on cost reporting entries after loop execution, so that I can verify token spend is tracked correctly.

24. As a smith developer, I want scenarios to declare which smith capabilities they exercise (matching `qtip-manifest.json` capabilities), so that qtip's resolver can filter scenarios to what the current environment supports.

25. As a smith developer, I want the self-improvement runner to record what it did in a local log, so that I can review the history of autonomous improvements over time.

26. As a smith developer, I want to be able to run the self-improvement loop on demand (`mise run integration:self-improve`), not just on the daily schedule, so that I can test the flow without waiting.

---

## Implementation Decisions

### Module 1: qtip Multi-Step Scenario Support

Extend qtip's scenario YAML schema to support an ordered `steps` array. Each step contains its own `interaction` and `checks` block. Steps execute sequentially; if any step's checks fail, the scenario fails and remaining steps are skipped (teardown still runs). Add `setup` and `teardown` arrays that follow the same structure but run unconditionally before/after the main steps.

The extended schema:

```yaml
id: SMITH-LOOP-001
name: "GitHub issue to PR delivery"
applies_to:
  capabilities: [github-ingress, loop-lifecycle]
  interfaces: [cli, api]

setup:
  - interaction:
      type: cli
      command: "smith-integration reset-branch --repo $TEST_REPO --branch main --seed scenarios/webhook-to-pr/seed"

steps:
  - name: "Create loop from GitHub issue"
    interaction:
      type: cli
      command: "smith loop create --title 'Test: fix handler' --source-type github_issue --source-ref $TEST_REPO#1"
    checks:
      - type: json_path
        path: $.loop_id
        exists: true
      - type: status_code
        expected: 0
    outputs:
      loop_id: "$.loop_id"

  - name: "Wait for loop completion"
    interaction:
      type: cli
      command: "smith loop wait $loop_id --timeout 10m --output json"
    checks:
      - type: json_path
        path: $.state
        expected: "synced"
      - type: status_code
        expected: 0

  - name: "Verify PR was created"
    interaction:
      type: cli
      command: "gh pr list --repo $TEST_REPO --json number,title,headRefName --state open"
    checks:
      - type: json_path
        path: "$[?(@.headRefName =~ /smith-loop/)]"
        exists: true

teardown:
  - interaction:
      type: cli
      command: "smith-integration cleanup --repo $TEST_REPO --prefix smith-loop"
```

Key design choices:
- **Step outputs**: Steps can capture values from their evidence (via `outputs` map with JSONPath expressions) and make them available to subsequent steps as variable substitutions (`$loop_id`).
- **Setup/teardown are steps**: Same schema, different lifecycle. Teardown always runs even on failure.
- **Backward compatible**: Scenarios without `steps` continue to work as single-interaction scenarios (existing behavior).
- **Variable substitution**: `$VAR` references are resolved from step outputs and environment variables. Environment variables take precedence for externally-configured values like `$TEST_REPO`.

This requires changes to all four qtip crates:
- **qtip-catalog**: Parse the extended schema (steps, setup, teardown, outputs).
- **qtip-resolver**: No changes needed — resolution still operates on `applies_to`.
- **qtip-executor**: New `execute_workflow` path that runs setup → steps (sequentially, with output capture) → teardown. The existing `execute_scenario` path remains for single-interaction scenarios.
- **qtip-cli**: Detect scenario type (single vs. multi-step) and route to the correct executor path.

### Module 2: qtip Smith/GitHub Check Types

Add new check types to qtip-executor:

| Check Type | Evidence Source | What It Asserts |
|---|---|---|
| `loop_state` | CLI stdout (JSON) | Loop reached expected state |
| `github_pr_exists` | `gh pr list` stdout | PR exists matching criteria |
| `github_labels_match` | `gh issue view` stdout | Issue has expected labels |
| `github_comment_contains` | `gh issue view --comments` stdout | Comment matching pattern exists |

These are syntactic sugar over `json_path` and `stdout` checks, but they make scenarios readable and intention-clear. They are evaluated against CLI command evidence — no direct GitHub API calls from qtip itself. The scenario author writes the `gh` CLI command in the interaction; the check type provides structured assertion.

### Module 3: `smith loop wait`

Add a `wait` subcommand to the smith control CLI's loop resource:

```
smith loop wait <loop-id> [--timeout <duration>] [--interval <duration>] [--output json|text]
```

Behavior:
- Polls `GET /v1/loops/{id}` at the configured interval (default: 5s).
- Returns when loop state is terminal (`synced`, `flatline`, `cancelled`).
- On timeout: exits with code 124 (matching standard `timeout` command convention).
- On success (synced): exits with code 0.
- On failure (flatline): exits with code 1.
- On cancelled: exits with code 2.
- JSON output mode returns the full loop response on exit.

This lives in the existing control CLI route catalog system. The `wait` command is a new verb on the `loop` resource, implemented as a client-side polling loop using the existing API client.

### Module 4: Self-Improvement Runner

A new command surface in smith:

```
smith integration self-improve [--dry-run] [--scenario <name>]
```

And a corresponding mise task:

```
mise run integration:self-improve
```

The runner:
1. Checks for existing open `smith:self-improve` PRs. If any are awaiting review, skips with a message.
2. Selects the next improvement scenario from a rotation (round-robin through available self-improvement scenarios, tracking last-run in a local state file at `~/.smith/self-improve-state.json`).
3. Runs the scenario via qtip against the smith repo.
4. If the loop produces a PR, applies the `smith:self-improve` label.
5. Logs the run to `~/.smith/self-improve-history.log`.

Safety constraints enforced by the scenario definitions:
- `target_repo` must be the smith repo (or a fork).
- `file_scope` restricts which files the loop may modify (e.g., `**/*_test.go`, `docs/**`).
- `pr_required: true` — loops must create PRs, never push to main.
- `ci_must_pass: true` — the scenario asserts the PR passes CI before marking success.
- All PRs require human review before merge.

Daily scheduling is handled outside smith — a cron job or launchd plist that runs `doppler run -- mise run integration:self-improve`. The PRD defines the runner; the scheduling mechanism is a local system concern.

### Module 5: Mise Task Surface

New tasks in `mise.toml`:

```
integration:scenario    # Run a single named scenario
integration:all         # Run all integration scenarios
integration:self-improve # Run the self-improvement loop
integration:status      # Show last run results and open self-improvement PRs
```

All wrapped with `doppler run` for secret injection. The tasks invoke qtip with the smith manifest and scenarios from the test repo.

### Module 6: Test Repository Structure

Private repository `callmeradical/smith-integration`:

```
scenarios/
  webhook-to-pr/
    scenario.yaml           # Journey 1: issue -> loop -> PR
    seed/                   # Files to seed in test repo branch
  guardrail-rejection/
    scenario.yaml           # Journey 2: trigger rejection, assert comment
  prd-multi-story/
    scenario.yaml           # Journey 3: PRD -> N stories -> consolidation
  slash-commands/
    scenario.yaml           # Journey 4: /smith run, /smith preflight
  operator-override/
    scenario.yaml           # Journey 5: cancel/retry mid-flight
  self-improvement/
    improve-test-coverage.yaml
    fix-lint-warnings.yaml
    add-missing-docs.yaml
    improve-error-messages.yaml
README.md
```

The repo also contains a `seed/` directory with baseline files for scenarios that need a known starting state. Each scenario's setup phase resets the repo to this state.

### Module 7: Scenario Definitions (Initial Set)

**Scenario 1: webhook-to-pr** — Create a loop via CLI simulating a GitHub issue source. Wait for completion. Assert: loop state is synced, PR was created on the test repo, expected files exist on the branch.

**Scenario 2: guardrail-rejection** — Configure a workspace policy with a 0/hour quota. Attempt to create a loop. Assert: loop was not created (or was rejected), appropriate error/audit entry exists.

**Scenario 3: prd-multi-story** — Submit a 3-story PRD via the documents API. Wait for all story loops to complete. Assert: consolidation readiness transitions correctly, consolidation loop is created, final merged PR exists.

**Scenario 4: slash-commands** — Create a loop in review state. Simulate `/smith preflight` via API. Assert: lifecycle labels transition correctly. Simulate `/smith run`. Assert: loop transitions to running, eventually to synced.

**Scenario 5: operator-override** — Create a loop. Wait for it to reach running state. Cancel it via `POST /v1/control/override`. Assert: loop reaches cancelled state, audit log records the override.

**Scenario 6: self-improvement** — Target the smith repo. Create a loop with a task like "add unit tests for completion/protocol.go compensation path". Wait for completion. Assert: PR was created, only test files were modified, CI passes on the PR.

### Credential Flow

All secrets are stored in Doppler. The mise tasks invoke `doppler run` which injects:
- `SMITH_GIT_PAT` — GitHub PAT with repo scope on both `smith-integration` and `smith`
- `SMITH_API_TOKEN` — Auth token for the local smith-api
- Any other secrets needed by the local stack

The PAT is used by:
- The smith replica for git clone/push operations
- The `gh` CLI for PR/issue assertions in qtip check steps
- The repo state manager for branch reset/cleanup

### Environment Assumptions

The harness assumes a running local smith stack:
- etcd on `localhost:2379`
- smith-api on `localhost:8080`
- smith-core running and able to dispatch K8s jobs (or local replica execution)
- `smith`, `gh`, `git`, `qtip` binaries on PATH
- Doppler CLI configured with the smith project

---

## Testing Decisions

### What Makes a Good Test Here

Integration scenarios test **external behavior at system boundaries**: work goes in via a documented interface, artifacts come out at another boundary, and the scenario asserts on those artifacts. Scenarios should never assert on internal state (etcd keys, in-memory caches). They assert on what a user would see: loop states via the API, PRs on GitHub, comments on issues, labels on issues, cost in reports.

### What Gets Tested

- **qtip multi-step executor**: Unit tests for step sequencing, output capture/substitution, setup/teardown lifecycle, failure short-circuiting. The existing qtip test patterns (Rust unit tests per crate) apply directly.
- **qtip new check types**: Unit tests for each new check type against mock evidence. Follows the existing check evaluation test pattern in qtip-executor.
- **`smith loop wait`**: Unit test for the polling loop (mock API client returning state sequences). Integration test that creates a real loop on the local stack, waits, and asserts final state.
- **Repo state manager** (setup/teardown steps): Tested implicitly by running any scenario — if setup/teardown fails, the scenario fails.
- **Self-improvement runner**: Unit test for the skip-if-open-PR logic and rotation selection. The actual self-improvement scenarios are their own integration tests.

### Prior Art

- qtip crate tests: `/Users/lars/Dev/qtip/crates/qtip-executor/src/lib.rs` (check evaluation tests)
- smith e2e tests: `/Users/lars/Dev/smith/internal/source/e2e/` (httptest-based workflow tests)
- smith verification harness: `/Users/lars/Dev/smith/internal/source/verification/harness.go` (outcome assertions)

---

## Out of Scope

- **Running in GitHub Actions or CI** — This harness runs against the local environment only. CI integration is a future concern.
- **GitHub App authentication for the test repo** — PAT via Doppler is sufficient. GitHub App installation on the test repo is not needed.
- **Performance/load testing** — This harness validates correctness, not throughput.
- **Chaos engineering** — Fault injection and resilience testing are separate concerns.
- **Web UI testing** — Smith has no web UI; all interaction is API/CLI/GitHub.
- **Multi-tenant isolation testing** — Single-user local environment only.
- **Backward compatibility / upgrade path testing** — Out of scope for this PRD.
- **Real GitHub webhook delivery** — Scenarios simulate webhook payloads via the API, not actual GitHub-to-smith webhook delivery. Testing real webhook delivery requires a publicly routable endpoint, which is out of scope for local testing.

---

## Further Notes

### The Dogfooding Loop

The self-improvement scenarios create a virtuous cycle: smith runs loops to improve itself, those loops exercise the full system, and the resulting PRs both improve smith and validate that the system works. If a self-improvement loop fails, that failure is itself a signal about system health.

Over time, the set of self-improvement scenarios should grow organically. As smith gains capabilities, new scenarios can target those capabilities for autonomous improvement.

### Relationship to Existing Tests

This harness complements, not replaces, the existing test infrastructure:
- **Unit tests** (`mise run test:unit`) verify internal logic.
- **Hermetic e2e tests** (`mise run test:e2e:*`) verify integration between internal components with mocked externals.
- **Acceptance tests** (`mise run test:acceptance`) verify behavior contracts via BDD.
- **Live integration tests** (this PRD) verify the full system against real infrastructure.
- **Self-improvement loops** (this PRD) continuously validate and improve the system.

### qtip Manifest Updates

The smith `qtip-manifest.json` should be updated to reflect the new scenario repository (`callmeradical/smith-integration` instead of `callmeradical/scenarios`) or both should be supported. The capabilities and interfaces declarations are already comprehensive.

### Incremental Delivery

This PRD can be delivered incrementally:
1. `smith loop wait` (unblocks everything else)
2. qtip multi-step scenario support (the core engine extension)
3. Test repo + first scenario (webhook-to-pr)
4. Remaining 5 scenarios
5. Self-improvement runner + daily schedule
6. Mise task surface

Each increment is independently valuable and testable.
