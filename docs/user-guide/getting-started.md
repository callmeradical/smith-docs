# Getting Started

Smith is an autonomous orchestration platform that turns requirements into code. It uses loops to execute a continuous cycle of plan, implement, validate, and iterate until your goals are met.

## Core Concepts

- **Smithfile**: A YAML file at your repo root that declares how smith should work with your project. Required for all repos.
- **Loop**: A long-running autonomous process that works on a task until it is synced (complete) or flatlines (failed).
- **Anomaly**: A discrete unit of work — a bug, feature, or task that a loop resolves.
- **Guardrails**: Safety constraints the agent must follow. Required — loops are blocked without them.
- **PRD**: A product requirement document that defines user stories for smith to implement.
- **Task Contract**: A formal agreement specifying what needs to be done and how it will be validated.

## Quick Start

### 1. Create a Smithfile

```bash
smith smithfile init > Smithfile
```

Edit it with your project's build commands, test commands, and guardrails. See [Smithfile Reference](smithfile.md).

### 2. Commit and Attach

```bash
git add Smithfile && git commit -m "chore: add Smithfile" && git push
```

Attach the repo via the GitHub App. Smith validates the Smithfile and auto-creates a project.

### 3. Define Work

Write a PRD or create a GitHub issue:

```bash
smith prd create "My Feature" --template feature --out feature.md
# Edit feature.md with your user stories
smith prd submit --file feature.md
```

Or label a GitHub issue with `smith:ready`.

### 4. Monitor

```bash
smith loop list
smith loop logs <loop-id> --follow
```

## How Loops Work

When a loop starts, smith:

1. Clones your repository
2. Builds a knowledge graph of the codebase (structural + semantic map)
3. Reads guardrails and context references
4. Generates a technical spec and implementation plan
5. Implements changes following your guardrails and build instructions
6. Runs validation commands
7. Commits and pushes results

The agent queries the knowledge graph first (before reading source files), which reduces token usage and improves architectural decisions.

## What You Need

- The smith GitHub App installed on your GitHub organization
- The `smith` CLI installed
- A repository with a Smithfile committed to the default branch
- Guardrails defined (in the Smithfile or as GUARDRAILS.md)

## Next Steps

- [Project Onboarding](project-onboarding.md) — step-by-step walkthrough
- [Smithfile Reference](smithfile.md) — complete field reference
- [Guardrails Quickstart](guardrails-quickstart.md) — writing effective guardrails
- [Knowledge Graphs](graphify-for-users.md) — how loops use the codebase graph
- [PRD Authoring](prd-authoring-workflow.md) — writing effective PRDs
- [Skills](../developer-guide/skill-volume-mounts.md) — extending loop capabilities
