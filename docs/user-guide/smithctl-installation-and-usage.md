# Smith CLI Installation and Usage

`smith` is the primary command-line interface for operating Smith.

It uses the REST API and a generated route catalog, and defaults to the `/api/v1` API surface automatically.

Terminology:

- `provider` commands manage **agent/LLM runtime profiles**.
- `integration` commands manage **external system connectors**.

See [Providers vs Integrations](providers-vs-integrations.md).

## Installation

### From Source

Install from the repository root:

```bash
go install ./cmd/smith
```

Important: use `./cmd/smith` (with `./`).
`go install cmd/smith` is interpreted as a Go stdlib path and fails.

Build all local binaries:

```bash
mise run build
```

### Release Binaries

Release artifacts are published at:

- [https://github.com/callmeradical/smith/releases](https://github.com/callmeradical/smith/releases)

## Configuration

`smith` reads `~/.smith/config.json` by default.

### Context file format

```json
{
  "current_context": "local",
  "contexts": {
    "local": {
      "server": "http://127.0.0.1:8080",
      "token": "",
      "output": "table",
      "features": {
        "api": true
      }
    }
  }
}
```

### Server URL behavior

Set `server` to the API root (for example `http://127.0.0.1:8080`).

The CLI normalizes suffixes and strips trailing `/api`, `/v1`, or `/api/v1` if provided, then the client automatically calls `/api/v1/*` endpoints.

### Configuration precedence

Highest precedence wins:

1. CLI flags (`--server`, `--token`, `--output`)
2. Environment variables
3. Selected context in `config.json`
4. Built-in defaults

### Environment variables

- `SMITH_API_URL`: API root URL
- `SMITH_OPERATOR_TOKEN`: bearer token
- `SMITH_CONTEXT`: context name override
- `SMITH_OUTPUT`: output mode override (`text|json|yaml|table`)
- `SMITH_FEATURE_API`: enables/disables `api` and generated API resources (`true|false`)

## Global flags

- `--server URL`: API root URL
- `--token TOKEN`: bearer token
- `--config PATH`: config file path (default `~/.smith/config.json`)
- `--context NAME`: context name
- `--output text|json|yaml|table`: output renderer

## Resource model

Use top-level resources directly:

- `smith loop ...`
- `smith project ...`
- `smith provider ...`
- `smith integration ...`
- `smith backup ...`
- `smith prd ...`
- `smith config ...`

Core resources:

- `backup`: backup export/import/status
- `config`: context + defaults + feature flags
- `integration`: external connector discovery/lifecycle, GitHub app, scope, issue actions
- `loop`: lifecycle/logs/runtime/cost
- `prd`: create/submit/validate/import/export
- `project`: project metadata and repository targeting
- `provider`: agent/LLM runtime provider profiles and credentials
- `version`: build metadata

## Output modes

Supported output renderers:

- `text`
- `json`
- `yaml`
- `table`

Set per command:

```bash
smith --output yaml project list
```

Set as context default:

```bash
smith config set-context local --output table
```

## Feature flags in CLI config

The low-level `api` surface is feature-gated.

Enable it for a context:

```bash
smith config set-context local --feature api=true
smith config use-context local
```

When disabled, `smith api ...` and generated API resources return a clear message with the command needed to enable it.

## High-value workflows

### Provider and project onboarding

Provider-profile-first ordering is enforced for `project add/configure` and `loop create`.

```bash
smith provider add \
  --id codex-default \
  --type codex \
  --default-model gpt-5.4 \
  --credential-id codex-default-key \
  --api-key "$SMITH_CODEX_API_KEY"

smith project add \
  --id smith \
  --repo acme/smith \
  --provider-profile-id codex-default
```

### Loop lifecycle

```bash
smith loop list
smith loop create --title "Fix flaky test" --source-type interactive --source-ref terminal/manual
smith loop logs <loop_id> --follow
smith loop cancel <loop_id> --reason "superseded"
```

### Integration lifecycle (install/upgrade/uninstall)

`smith integration install|upgrade|uninstall` shells out to Helm and reports executed commands (with sensitive values redacted).

```bash
source ~/.smith/.env

smith integration install \
  --id github \
  --chart smith/provider-github \
  --repo oci://ghcr.io/callmeradical/charts \
  --namespace smith-system \
  --set-env providerGitHub.env.SMITH_GITHUB_CLIENT_ID=SMITH_GITHUB_CLIENT_ID \
  --set-env providerGitHub.env.SMITH_GITHUB_CLIENT_SECRET=SMITH_GITHUB_CLIENT_SECRET \
  --wait
```

Uninstall:

```bash
smith integration uninstall --id github --namespace smith-system --wait
```

### Generated API resources and raw API access

With `api` enabled:

```bash
smith api catalog
smith api get /loops
smith public readyz
smith loops by-id <loop_id>
```

Notes:

- `smith api request` auto-prefixes `/api/v1` unless `--no-api-prefix` is set.
- `public` resource routes execute without `/api/v1` prefix (for example `/readyz`).

## References

- [Loop ingress and CLI contracts](../developer-guide/loop-ingress-and-cli.md)
- [Settings and API surface](settings-api-and-console.md)
- [Environment variables](../ops/environment-variables.md)
