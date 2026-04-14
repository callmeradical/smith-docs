# Project Onboarding

This guide walks you through connecting a repository to smith for autonomous loop execution. By the end, your repo will have a project, guardrails, and be ready to run loops.

## Prerequisites

- The smith GitHub App installed on your GitHub organization
- The `smith` CLI installed and configured (`smith config set-context`)
- A repository you want smith to work on

## Step 1: Create a Smithfile

The Smithfile is the contract between your repo and smith. It declares runtime configuration, provider preferences, build instructions, and guardrails.

Generate a template:

```bash
smith smithfile init > Smithfile
```

Edit the generated file. At minimum, set:

```yaml
version: 1

provider:
  profile: claude-default

max_iterations: 30

build_instructions: |
  ## Build
  go build ./...

  ## Test
  go test ./...

  ## Lint
  golangci-lint run

guardrails: |
  - Always run tests before committing
  - Do not modify generated files
  - Use conventional commit messages
```

See [Smithfile Reference](smithfile.md) for all available fields.

## Step 2: Add Guardrails

Guardrails are safety constraints that autonomous agents must follow. Without guardrails, smith will refuse to run loops on your repo.

You can provide guardrails in two ways:

1. **Smithfile `guardrails` field** (recommended for project-specific rules)
2. **`GUARDRAILS.md` at the repo root** (for detailed, structured constraints)

If both exist, both are available to the agent. If neither exists, loops will be blocked and smith will open a GitHub issue on your repo with instructions.

See [Guardrails Quickstart](guardrails-quickstart.md) for examples.

## Step 3: Commit and Push

```bash
git add Smithfile
git commit -m "chore: add Smithfile for smith integration"
git push origin main
```

The Smithfile must be on the default branch for attachment to succeed.

## Step 4: Attach the Repository

Attach the repo through the GitHub App integration. Smith will fetch the Smithfile, validate it, and auto-create a project.

What happens:
1. Smith fetches the Smithfile from your repo's default branch
2. Validates the YAML and all fields
3. Auto-creates a project with a deterministic ID derived from the repo name
4. Sets GitHub App credentials on the project automatically
5. Checks for guardrails and opens a GitHub issue if they're missing

If the Smithfile is missing, the attachment is rejected and a GitHub issue is opened on the repo with setup instructions.

## Step 5: Run Your First Loop

With the project created, you can start loops in several ways.

### Submit a PRD

```bash
smith prd create "My Feature" --template feature --out feature.md
# Edit feature.md with your user stories
smith prd submit --file feature.md
```

### Label a GitHub Issue

1. Create a GitHub issue describing the work
2. Add the `smith:ready` label
3. Smith picks up the issue, creates a loop, and starts working

## What Happens Next

When a loop starts, smith:
1. Clones your repository
2. Builds a knowledge graph of the codebase
3. Generates a technical spec and implementation plan
4. Implements the changes following your guardrails
5. Runs your validation commands
6. Commits and pushes the results

Monitor progress:

```bash
smith loop list
smith loop logs <loop-id> --follow
```

## Troubleshooting

**"Repository does not contain a Smithfile"** -- Commit a Smithfile to the default branch. Run `smith smithfile init` for a template.

**"Smithfile has validation errors"** -- Run `smith smithfile validate` locally to see the errors.

**Loop flatlines with "guardrails-missing"** -- Add guardrails to your Smithfile or commit a `GUARDRAILS.md` to the repo root.

## See Also

- [Smithfile Reference](smithfile.md)
- [Guardrails Quickstart](guardrails-quickstart.md)
- [Knowledge Graphs](graphify-for-users.md)
