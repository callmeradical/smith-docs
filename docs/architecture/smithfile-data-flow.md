# Smithfile Data Flow

The Smithfile is a YAML configuration file committed to the root of a target repository. It defines how smith configures and executes autonomous loops for that repository -- runtime images, provider preferences, lifecycle scripts, build instructions, guardrails, and disposition profiles.

## Sequence Diagram

```mermaid
sequenceDiagram
    participant User
    participant GitHubApp as GitHub App
    participant API as smith-api
    participant GitHubAPI as GitHub API
    participant ProjectStore

    User->>GitHubApp: attach repo (full_name)
    GitHubApp->>API: POST /v1/integrations/github-app/repositories/attach
    API->>API: Verify installation connected, repo in scope

    API->>GitHubAPI: GET /repos/{owner}/{repo}/contents/Smithfile

    alt Smithfile found
        API->>API: Parse YAML, Validate, Derive project ID
        API->>API: Merge Smithfile into Project
        API->>ProjectStore: Upsert project
        API->>GitHubAPI: Check GUARDRAILS.md
        alt no guardrails
            API->>GitHubAPI: Open issue "guardrails missing"
        end
        API->>User: 200 {repository, project}
    else no Smithfile
        API->>GitHubAPI: Open issue "Smithfile required"
        API->>User: 422 smithfile_required
    end
```

## Attachment-Time Flow

When a user attaches a repository via the GitHub App, the following sequence executes in `handleGitHubAppRepositoryAttachmentMutation` (in `cmd/smith-api/handlers_auth_github_app_repositories.go`):

1. **Authorization and scope check.** The handler verifies the installation is connected and the repository is within the installation's scope. If the repo is not found in the installation's repository list, a `422 repository_outside_installation_scope` error is returned.

2. **Smithfile fetch.** The `smithfileReadFn` callback (built by `buildSmithfileReadFn` in `cmd/smith-api/loop_creation.go`) fetches the Smithfile from the repo's default branch via the GitHub Contents API:
   - Calls `smithfile.ReadFromRepo()` (in `internal/source/smithfile/reader.go`), which fetches `GET /repos/{owner}/{repo}/contents/Smithfile`.
   - If not found, the handler opens a GitHub issue with setup instructions and returns `422 smithfile_required`.
   - If found but invalid, returns `422 smithfile_invalid` with the validation errors.

3. **Project creation.** On a valid Smithfile:
   - A deterministic project ID is derived: `identity.ProjectIDFromRepo(repoFullName)` produces `proj-<sha256-prefix>` from the lowercase repo full name.
   - A `provider.Project` is initialized (or loaded if it already exists) with repo bindings set to the attached repository.
   - `smithfile.Merge()` (in `internal/source/smithfile/merge.go`) merges the Smithfile fields into the project, respecting `SmithfileOverrides` -- any field name present in the overrides map retains the server-side value.
   - The GitHub App ID and installation ID are attached to the project.
   - The project is persisted via `projectUpsertFn`.

4. **Guardrails check.** The handler checks for guardrails in two locations:
   - The `guardrails` field in the parsed Smithfile.
   - A `GUARDRAILS.md` file at the repo root (fetched via the Contents API).
   - If neither is found, a GitHub issue is opened warning that loops will be blocked until guardrails are present.

5. **Response.** The handler returns `200 {repository, project}` with the full repository record and the created/updated project.

## Dispatch-Time Flow

When a loop is created (via `createOneLoop` in `cmd/smith-api/loop_creation.go`), the Smithfile is re-read from the active repository to pick up any changes since attachment:

1. **Project lookup.** The loop metadata includes a `project_id`. The project is loaded from `ProjectStore`.

2. **Active binding resolution.** `resolveProjectActiveRepoBinding()` finds the repo binding where `IsActive == true`. If none exists, the loop is rejected with `422 missing-active-repo`.

3. **Smithfile merge.** If `cfg.smithfileEnabled` is true, `mergeSmithfileFromRepo()` fetches the Smithfile from the active repo and calls `smithfile.Merge()` to update the project in memory. This ensures the loop picks up any Smithfile changes without requiring re-attachment.

4. **Metadata propagation.** The merged project's fields are propagated into the loop's metadata map:
   - `project_active_repo_full_name`, `project_repo_url`
   - `project_max_iterations` / `max_iterations`
   - `project_github_app_id` / `github_installation_id`
   - `workspace_seed_image`, `runtime_image`, `runtime_pull_policy`
   - `project_runtime_env_json`, `lifecycle_scripts_json`

## Merge Semantics

The `smithfile.Merge()` function (in `internal/source/smithfile/merge.go`) applies repo-owned configuration to a server-side project. The merge follows these rules:

- **Smithfile wins by default.** If the Smithfile specifies a value for a field, it overwrites the project's value.
- **Server-side overrides.** If a field name appears in the project's `SmithfileOverrides` map (e.g., `{"runtime_image": true}`), the server-side value is preserved regardless of the Smithfile.
- **Unowned fields are never touched.** Credentials, `target_namespace`, repo bindings, and GitHub App IDs are not modified by the merge.

Fields merged from Smithfile:

| Smithfile Field | Project Field | Description |
|---|---|---|
| `runtime.image` | `RuntimeImage` | Container image for the worker pod |
| `runtime.pull_policy` | `RuntimePullPolicy` | Image pull policy (Always, IfNotPresent) |
| `runtime.skills_image` | `SkillsImage` | Init container image for skill mounts |
| `runtime.skills_pull_policy` | `SkillsPullPolicy` | Skills image pull policy |
| `provider.profile` | `ProviderProfileID` | LLM provider profile reference |
| `max_iterations` | `MaxIterations` | Maximum implementation iterations per loop |
| `env` | `RuntimeEnv` | Environment variables injected into the runtime |
| `lifecycle` | `LifecycleScripts` | Named scripts (setup, teardown, validate) |
| `dispositions` | `DispositionProfiles` | Per-disposition commands and prompts |

## Entity Relationships

```mermaid
erDiagram
    Smithfile {
        int version
        string build_instructions
        string guardrails
        map env
        map lifecycle
        map dispositions
    }

    Project {
        string id "proj-<hash>"
        string name
        string repo_url
        string active_repo_full_name
        string provider_profile_id
        string runtime_image
        int max_iterations
        map smithfile_overrides
        string smithfile_sha
    }

    ProjectRepoBinding {
        int64 repo_id
        string repo_full_name
        string repo_url
        bool is_active
    }

    GitHubAppInstallationRepository {
        int64 repo_id
        string full_name
        string default_branch
        bool attached
        string installation_id
    }

    Smithfile ||--|| Project : "merged into (smithfile.Merge)"
    Project ||--|{ ProjectRepoBinding : "has repo_bindings[]"
    ProjectRepoBinding ||--|| GitHubAppInstallationRepository : "references same repo"
    GitHubAppInstallationRepository }|--|| Project : "attachment creates"
```

## Key Source Files

| File | Role |
|---|---|
| `cmd/smith-api/handlers_auth_github_app_repositories.go` | Attachment handler, Smithfile gate, issue creation |
| `cmd/smith-api/loop_creation.go` | `buildSmithfileReadFn`, `mergeSmithfileFromRepo`, loop creation with project merge |
| `internal/source/smithfile/reader.go` | `ReadFromRepo` -- fetch, parse, validate from GitHub Contents API |
| `internal/source/smithfile/merge.go` | `Merge` -- apply Smithfile fields to Project with override support |
| `internal/source/smithfile/smithfile.go` | `Smithfile` struct definition and YAML tags |
| `internal/source/provider/project_store.go` | `Project`, `ProjectRepoBinding` types, `ProjectStore` interface |
| `pkg/identity/identity.go` | `ProjectIDFromRepo` -- deterministic ID generation |
