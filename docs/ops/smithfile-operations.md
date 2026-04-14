# Smithfile Operations Guide

This guide covers operational concerns for managing Smithfiles across repositories and projects.

## Validating Smithfiles in CI Pipelines

The Smithfile parser and validator are available in the `internal/source/smithfile` package. Validation can be integrated into CI pipelines by parsing the Smithfile and checking for errors before merge.

A minimal CI validation step:

1. Parse the `Smithfile` at the repository root using `smithfile.ParseFile("Smithfile")`.
2. Run `smithfile.Validate(sf)` on the parsed result.
3. Fail the pipeline if any `ValidationError` entries are returned.

Validation checks include:

- **Version**: Must be `1` (the only supported version).
- **Environment keys**: Must match `^[A-Za-z_][A-Za-z0-9_]*$` and must not use the reserved `SMITH_` prefix.
- **Lifecycle events**: Must be one of `startup`, `post_environment`, `pre_workflow`, `post_workflow`, `pre_finalize`, `on_failure`. Scripts must not be empty.
- **Pull policies**: Must be `IfNotPresent`, `Always`, `Never`, or empty.
- **Max iterations**: Must be >= 0 when specified.
- **Dispositions**: Must use recognized disposition names and define at least one command or prompt.

When a Smithfile fails validation during repo attachment or loop creation, smith logs a warning and falls back to server-side project configuration. The loop is not blocked by Smithfile validation failures -- it proceeds with whatever server-side config exists.

## Using SmithfileOverrides for Operator Control

The `SmithfileOverrides` field on a project (`provider.Project`) is a `map[string]bool` that lets operators lock specific fields to server-side values. When a key is set to `true`, the Smithfile value for that field is ignored during merge.

Available override keys:

| Key | Locks Field |
|---|---|
| `runtime_image` | Container image for loop execution |
| `runtime_pull_policy` | Image pull policy |
| `skills_image` | Skills sidecar image |
| `skills_pull_policy` | Skills image pull policy |
| `provider_profile_id` | LLM provider profile |
| `max_iterations` | Maximum loop iterations |
| `runtime_env` | Environment variables |
| `lifecycle_scripts` | Lifecycle hook scripts |
| `disposition_profiles` | Disposition-specific commands and prompts |

Set overrides via the project API:

```bash
curl -X PUT http://localhost:8080/v1/projects/my-project \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "id": "my-project",
    "smithfile_overrides": {
      "runtime_image": true,
      "max_iterations": true
    }
  }'
```

This is useful when operators need to enforce a specific runtime image across all repos (for security patching, compliance, etc.) while still allowing repository owners to control other settings.

## Environment Variables Related to Smithfile

| Variable | Default | Purpose |
|---|---|---|
| `SMITH_SMITHFILE_ENABLED` | `false` | Legacy gate flag for Smithfile processing. Being removed -- new deployments should not rely on this flag. |

Smithfile processing is triggered automatically during loop creation and repo attachment when the GitHub App or PAT client can access the target repository. No additional environment variable is needed for the core Smithfile read/parse/merge path.

## Monitoring Attachment Failures

When a repository is attached to a project (via GitHub App repository selection), the Smithfile read function runs automatically:

1. Fetches the `Smithfile` from the repository's default branch.
2. Parses and validates the file.
3. Merges the Smithfile into the project configuration.
4. Checks for guardrails presence and emits warnings if missing.

Attachment issues surface in several ways:

- **Parse failures**: Logged at `warn` level with the message `smithfile: parse failed`. Check API logs for the owner, repo, ref, and error.
- **Validation failures**: Logged at `warn` level with the message `smithfile: validation failed`. The `ReadResult` includes a list of `ValidationError` entries that describe each issue.
- **Fetch failures**: Logged at `warn` level with the message `smithfile: fetch failed`. Usually indicates a token/permission problem.
- **Guardrails warnings**: When attachment detects no guardrails (neither Smithfile `guardrails` field nor `GUARDRAILS.md` at repo root), a warning is returned: "Repository has no guardrails." Loops will be blocked with `guardrails-missing` until guardrails are added.

To proactively monitor:

- Watch API logs for `smithfile:` prefixed warning messages.
- Monitor loops that flatline with reason `guardrails-missing` -- this indicates a missing guardrails configuration.
- Check project audit records for `create-project` events to confirm Smithfile merge ran during project setup.
