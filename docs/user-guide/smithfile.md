# Smithfile Reference

The Smithfile is a YAML configuration file at the root of your repository that tells smith how to run autonomous loops for your project. It is the single source of truth for runtime images, provider preferences, execution limits, namespace targeting, lifecycle hooks, build instructions, and guardrails.

When you attach a repo via the GitHub App, smith reads the Smithfile, validates it, and auto-creates a project. Without a Smithfile, attachment is rejected.

## Quick Start

Generate a template:

```bash
smith smithfile init > Smithfile
```

Edit it, commit to your default branch, and attach the repo via the GitHub App.

Install the authoring skill for guided generation:

```bash
smith skill install smithfile-skill
```

## Format

The Smithfile is a YAML file named `Smithfile` (no extension) at the repository root.

```yaml
version: 1

runtime:
  image: ghcr.io/myorg/smith-runtime:latest
  pull_policy: Always
  skills_image: ghcr.io/myorg/smith-skills:latest
  skills_pull_policy: IfNotPresent

provider:
  profile: claude-default

namespace: smith-system

max_iterations: 30

env:
  NODE_ENV: test
  CI: "true"

lifecycle:
  startup: "npm ci"
  post_environment: "mise install"
  pre_workflow: "npm run lint:check"
  post_workflow: "npm run test:coverage"
  pre_finalize: "npm run build"
  on_failure: "npm run test -- --reporter=verbose 2>&1 | tail -50"

dispositions:
  feature:
    implement_commands:
      - "npm run test"
      - "npm run build"
    validate_commands:
      - "npm run lint"
    implement_prompts:
      - "Follow TDD workflow. Write failing tests first."
  bug-fix:
    diagnose_commands:
      - "npm run test -- --reporter=verbose"
    implement_commands:
      - "npm run test"

build_instructions: |
  ## Build
  npm ci && npm run build

  ## Test
  npm run test

  ## Lint
  npm run lint

guardrails: |
  - Never modify files under vendor/
  - Always run tests before committing
  - Use conventional commits format
```

## Fields

### version (required)

Must be `1`. Used for forward compatibility.

### runtime

Container images for loop execution.

| Field | Default | Description |
|---|---|---|
| `image` | (none) | Container image for the loop runtime |
| `pull_policy` | `IfNotPresent` | `IfNotPresent`, `Always`, or `Never` |
| `skills_image` | (none) | Container image for skills/tools |
| `skills_pull_policy` | `IfNotPresent` | Pull policy for skills image |

### provider

| Field | Default | Description |
|---|---|---|
| `profile` | `codex-default` | Server-side provider profile ID (`codex-default`, `claude-default`, `gemini-default`) |

### namespace

The Kubernetes namespace where loop worker pods are scheduled. Defaults to `smith-system` if not set on either the Smithfile or the project.

```yaml
namespace: my-team-namespace
```

### max_iterations

Maximum loop iterations before termination. Must be >= 0. Default: 0 (unbounded, uses the system default of 25).

### env

Environment variables injected into the runtime container. Keys must match `[A-Za-z_][A-Za-z0-9_]*`. The `SMITH_` prefix is reserved and will be rejected.

### lifecycle

Shell scripts executed at specific points in the loop lifecycle. Each script runs via `sh -lc`.

| Event | When it runs |
|---|---|
| `startup` | Before loop iterations begin (install deps, fetch tools) |
| `post_environment` | After environment setup |
| `pre_workflow` | Before the main agent workflow (lint checks) |
| `post_workflow` | After the workflow completes (test suite) |
| `pre_finalize` | Before finalization |
| `on_failure` | On loop failure (diagnostic output) |

### dispositions

Per-issue-type execution recipes. Each disposition can define commands and prompts for four phases: `diagnose`, `implement`, `validate`, `handoff`.

Valid disposition keys: `feature`, `bug-fix`, `refactor`, `chore`, `autofix`, `research`, `other`.

Each phase supports both commands (shell scripts) and prompts (text guidance for the agent):

```yaml
dispositions:
  feature:
    implement_commands:
      - "go test ./..."
    implement_prompts:
      - "Follow TDD workflow."
    validate_commands:
      - "golangci-lint run"
```

### build_instructions

A multi-line string with build, test, and lint instructions for the LLM agent. This absorbs the role of `AGENTS.md` — if both exist, the Smithfile field takes precedence at runtime.

### guardrails

A multi-line string with project-specific safety constraints for the LLM agent. Without guardrails (neither this field nor a `GUARDRAILS.md` at repo root), loops are blocked. See [Guardrails Quickstart](guardrails-quickstart.md).

## CLI Commands

Validate a Smithfile:

```bash
smith smithfile validate              # validates ./Smithfile
smith smithfile validate path/to/Smithfile
```

Generate a template:

```bash
smith smithfile init > Smithfile
```

Install the authoring skill (guided Smithfile generation):

```bash
smith skill install smithfile-skill
```

## What Happens When You Attach a Repo

When you attach a repository via the GitHub App:

1. Smith fetches the Smithfile from the repo's default branch
2. If no Smithfile: attachment rejected, GitHub issue opened with setup instructions
3. If invalid Smithfile: attachment rejected with validation errors
4. If valid: project auto-created with deterministic ID (`proj-<hash>` from repo name)
5. Smithfile config merged into the project (runtime, provider, namespace, lifecycle, etc.)
6. GitHub App credentials (app ID, installation ID) set automatically
7. If no guardrails found: attachment succeeds but a GitHub issue is opened warning that loops will be blocked

## How Loops Use the Smithfile

At loop dispatch time, smith re-reads the Smithfile from the repo and merges it into the project config. This means Smithfile changes take effect on the next loop without re-attachment.

During loop execution, artifacts are scoped per-loop under `.smith/<loop-id>/`:

```
.smith/smi-abc12-github-issue-owner-repo/
  graph.json              # knowledge graph (built before planning)
  tech-spec.md            # generated technical specification
  implementation-plan.md  # generated implementation plan
  guardrails.md           # loop guardrails template
  project-guardrails.md   # from Smithfile guardrails field
  build-instructions.md   # from Smithfile build_instructions field
  progress.md             # iteration progress log
  errors.log              # error log
  activity.log            # activity log
  run.log                 # detailed run log
  run-summary.md          # run summary
  references/
    GUARDRAILS.md         # smith guardrails reference
    CONTEXT_ENGINEERING.md
```

The loop execution order is:

1. Clone repository (from PV mirror if available, GitHub otherwise)
2. Build knowledge graph (graphify, before planning)
3. Generate tech spec (agent has graph for codebase structure)
4. Generate implementation plan (agent has graph + tech spec)
5. Check guardrails gate (block if absent)
6. Run implementation iterations (agent has graph + plan + guardrails)
7. Push results and create PR

## Merge Semantics

When both a Smithfile and server-side project config exist, the Smithfile fields take precedence. Operators can override specific fields using `SmithfileOverrides` on the project — those fields revert to server-side values.

| Smithfile Field | Overridable | Notes |
|---|---|---|
| `runtime.image` | Yes | |
| `runtime.pull_policy` | Yes | |
| `runtime.skills_image` | Yes | |
| `runtime.skills_pull_policy` | Yes | |
| `provider.profile` | Yes | |
| `namespace` | Yes | Defaults to `smith-system` |
| `max_iterations` | Yes | |
| `env` | Yes | |
| `lifecycle` | Yes | |
| `dispositions` | Yes | |

Fields the Smithfile never controls (always server-side): GitHub App credentials, secret references, approved operators.

## See Also

- [Project Onboarding](project-onboarding.md) — end-to-end setup guide
- [Guardrails Quickstart](guardrails-quickstart.md) — writing effective guardrails
- [Knowledge Graphs](graphify-for-users.md) — how loops use the codebase graph
- [Smithfile Technical Spec](../developer-guide/smithfile-spec.md) — developer reference
- [Smithfile Operations](../ops/smithfile-operations.md) — operator guide
