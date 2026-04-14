# Smithfile Specification

The Smithfile is a YAML configuration file placed at the root of a target repository. It allows repository owners to declare runtime, provider, environment, lifecycle, and disposition settings that smith reads at loop creation and execution time.

Source: `internal/source/smithfile/`

## YAML Schema

The file must be named `Smithfile` (case-sensitive, no extension) and placed at the repository root.

```yaml
version: 1

runtime:
  image: "ghcr.io/myorg/my-runtime:latest"
  pull_policy: "Always"              # IfNotPresent | Always | Never
  skills_image: "ghcr.io/myorg/my-skills:latest"
  skills_pull_policy: "IfNotPresent"

provider:
  profile: "claude-default"

namespace: "smith-system"

max_iterations: 30

env:
  NODE_ENV: "test"
  CI: "true"

lifecycle:
  startup: "npm ci"
  post_environment: "make deps"
  pre_workflow: "npm run lint"
  post_workflow: "npm test"
  pre_finalize: "npm run build"
  on_failure: "npm run cleanup"

dispositions:
  feature:
    diagnose_commands: ["npm test"]
    implement_commands: ["npm run build"]
    validate_commands: ["npm run lint"]
    handoff_commands: ["npm run e2e"]
    diagnose_prompts: ["Check test failures"]
    implement_prompts: ["Implement the feature"]
    validate_prompts: ["Verify lint passes"]
    handoff_prompts: ["Summarize changes"]
  bugfix:
    diagnose_commands: ["npm test -- --bail"]

build_instructions: |
  Always run tests before committing.
  Use conventional commits.

guardrails: |
  ### Sign: Read Before Writing
  - **Trigger**: Before modifying any file
  - **Instruction**: Read and understand existing behavior first
```

## Go Struct Types

```go
// Smithfile represents the parsed contents of a Smithfile at the root of a target repository.
type Smithfile struct {
    Version           int                            `yaml:"version"`
    Runtime           RuntimeConfig                  `yaml:"runtime,omitempty"`
    Provider          ProviderConfig                 `yaml:"provider,omitempty"`
    Namespace         string                         `yaml:"namespace,omitempty"`
    MaxIterations     *int                           `yaml:"max_iterations,omitempty"`
    Env               map[string]string              `yaml:"env,omitempty"`
    Lifecycle         map[string]string              `yaml:"lifecycle,omitempty"`
    Dispositions      map[string]DispositionConfig   `yaml:"dispositions,omitempty"`
    BuildInstructions string                         `yaml:"build_instructions,omitempty"`
    Guardrails        string                         `yaml:"guardrails,omitempty"`
}

type RuntimeConfig struct {
    Image            string `yaml:"image,omitempty"`
    PullPolicy       string `yaml:"pull_policy,omitempty"`
    SkillsImage      string `yaml:"skills_image,omitempty"`
    SkillsPullPolicy string `yaml:"skills_pull_policy,omitempty"`
}

type ProviderConfig struct {
    Profile string `yaml:"profile,omitempty"`
}

type DispositionConfig struct {
    DiagnoseCommands  []string `yaml:"diagnose_commands,omitempty"`
    ImplementCommands []string `yaml:"implement_commands,omitempty"`
    ValidateCommands  []string `yaml:"validate_commands,omitempty"`
    HandoffCommands   []string `yaml:"handoff_commands,omitempty"`
    DiagnosePrompts   []string `yaml:"diagnose_prompts,omitempty"`
    ImplementPrompts  []string `yaml:"implement_prompts,omitempty"`
    ValidatePrompts   []string `yaml:"validate_prompts,omitempty"`
    HandoffPrompts    []string `yaml:"handoff_prompts,omitempty"`
}
```

## Parsing Rules

Parsing is implemented in `parse.go`:

1. Raw YAML bytes are unmarshalled into the `Smithfile` struct using `gopkg.in/yaml.v3`.
2. The `version` field is required and must be present and non-zero.
3. Only `version: 1` is currently supported. Any other version produces an error.
4. `ParseFile(path)` reads from disk; `Parse(data)` accepts raw bytes.

The `ReadFromRepo` function in `reader.go` fetches the Smithfile from a remote repository via the `FileContentsReader` interface, looking for a file named `Smithfile` at the repository root. If the file is not found, `ReadResult.Found` is `false` (not an error). Parse or validation failures are logged as warnings and the caller falls back to server-side config.

## Validation Rules

Validation is implemented in `validate.go`. `Validate()` returns all errors found, not just the first.

### Environment Variable Keys (`env`)

- Keys must match the pattern `^[A-Za-z_][A-Za-z0-9_]*$`.
- Keys must not be empty.
- Keys must not use the reserved `SMITH_` prefix (case-insensitive).

### Lifecycle Events (`lifecycle`)

Allowed events:

- `startup`
- `post_environment`
- `pre_workflow`
- `post_workflow`
- `pre_finalize`
- `on_failure`

Event names are normalized to lowercase. Unknown events produce a validation error. Scripts must not be empty or whitespace-only.

### Pull Policies (`runtime.pull_policy`, `runtime.skills_pull_policy`)

Allowed values: `IfNotPresent`, `Always`, `Never`, or empty string (default).

### Max Iterations (`max_iterations`)

Must be >= 0 when present. A nil value means "use the project default."

### Dispositions (`dispositions`)

- Disposition keys are normalized via `model.NormalizeTaskDisposition()`. Unsupported dispositions produce a validation error.
- Each disposition must define at least one command or prompt entry.

## Merge Semantics

The merge function combines a server-side `provider.Project` with a parsed `Smithfile`:

```go
func Merge(project provider.Project, sf Smithfile, overrides map[string]bool) provider.Project
```

### Default Behavior: Smithfile Wins

When a Smithfile field has a non-zero/non-empty value, it takes precedence over the server-side project value. Fields the Smithfile does not set (zero values, nil, empty maps) leave the server-side project unchanged.

Mergeable fields:

| Smithfile Field | Project Field | Override Key |
|---|---|---|
| `runtime.image` | `RuntimeImage` | `runtime_image` |
| `runtime.pull_policy` | `RuntimePullPolicy` | `runtime_pull_policy` |
| `runtime.skills_image` | `SkillsImage` | `skills_image` |
| `runtime.skills_pull_policy` | `SkillsPullPolicy` | `skills_pull_policy` |
| `provider.profile` | `ProviderProfileID` | `provider_profile_id` |
| `namespace` | `TargetNamespace` | `target_namespace` |
| `max_iterations` | `MaxIterations` | `max_iterations` |
| `env` | `RuntimeEnv` | `runtime_env` |
| `lifecycle` | `LifecycleScripts` | `lifecycle_scripts` |
| `dispositions` | `DispositionProfiles` | `disposition_profiles` |

### Server-Side Override Mechanism

The `overrides` parameter is a `map[string]bool` stored on the project as `SmithfileOverrides`. When an override key is set to `true`, the server-side value wins for that field regardless of what the Smithfile declares.

```go
// On the Project struct:
SmithfileOverrides map[string]bool `json:"smithfile_overrides,omitempty"`
```

This allows operators to lock specific fields to server-controlled values while still allowing repository owners to manage the rest.

### Fields Never Modified by Merge

The following project fields are server-owned and are never touched by Smithfile merge:

- `ID`
- `GitHubAppID`, `GitHubInstallationID`, `GitHubAppSecretRef`
- Credential bindings
- Repo bindings

### Normalization

During merge:

- Environment keys and values are trimmed of whitespace. Empty keys are dropped.
- Lifecycle event names are lowercased and trimmed. Empty keys/scripts are dropped.
- Disposition keys are normalized through `model.NormalizeTaskDisposition()`. For example, `bug-fix` normalizes to `bugfix`.
