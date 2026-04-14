# Changelog

## v0.13.0

Release date: 2026-04-11

This minor release introduces the Smithfile convention, graphify knowledge graph integration, and guardrails enforcement.

### Highlights

- **Smithfile**: Repository-owned project configuration via `Smithfile` at repo root. Parser, validator, merge logic, GitHub Contents API fetch at dispatch time, replica-side build instructions and guardrails extraction.
- **Smithfile-gated repo attachment**: Repos must have a valid Smithfile to be attached via GitHub App. Auto-creates project with deterministic ID. Missing Smithfile triggers a GitHub issue with setup instructions. Closes #276.
- **Graphify knowledge graph pre-work**: Builds structural and semantic knowledge graph before loop iterations. Push webhooks trigger incremental rebuilds. Supergraph for multi-repo projects with cross-repo edge discovery.
- **Guardrails enforcement**: Loops blocked without guardrails. Missing guardrails triggers a GitHub issue.
- **CI pipeline optimization**: Parallelized stages (~33% faster). Topology gates moved to nightly.
- **Comment poller**: PAT-based comment polling for installations without webhooks.

### Included Changes

- `6c2cac2` - `feat(smithfile): add repository-owned project configuration via Smithfile`
- `5145faf` - `feat(api): gate repo attachment on Smithfile, auto-create project`
- `ba26a53` - `feat(graphify): knowledge graph pre-work, push webhook rebuild, supergraph`
- `1afc80c` - `feat(api): open issues for missing Smithfile/guardrails, block loops without guardrails`
- `ed2868d` - `perf(ci): parallelize pipeline stages for ~33% faster builds`
- `96b68e7` - `feat(api): comment poller for PAT installs`

## v0.12.1

Release date: 2026-04-11

- Bump `github.com/aws/aws-sdk-go-v2/service/s3` from 1.97.1 to 1.97.3

## v0.12.0

Release date: 2026-04-11

- Smithfile parser, validator, merge, CLI (gated behind `SMITH_SMITHFILE_ENABLED`)
- CI parallelization, nightly topology gates
- Comment poller for PAT installations

## v0.11.0

Release date: 2026-04-10

- Comment-driven issue lifecycle
- GitHub App ServiceRegistrar refactor
- Store interface focused contracts

## v0.10.1

Release date: 2026-04-01

This patch release addresses critical container vulnerabilities in the console runtime image.

### Highlights

- Upgraded the default console runtime base image from `nginxinc/nginx-unprivileged:1.27-alpine3.20` to `nginxinc/nginx-unprivileged:1.29-alpine3.23`.
- Updated all default image wiring (`docker/console.Dockerfile`, `docker-bake.hcl`, and `Makefile`) to keep local/dev/CI behavior aligned.
- Updated operations docs to reflect the new secure default image baseline.

### Included Changes

- `7e1644d` - `security(console): upgrade base image to alpine3.23` (PR #297, closes issue #296)

### Notes

- This release specifically remediates the `smith-console` critical findings reported in issue #296 (`CVE-2025-15467` and `CVE-2024-56171`).

## v0.10.0

Release date: 2026-04-01

This minor release lands the broader CLI/API/console migration wave, integration lifecycle expansion, auth/bootstrap improvements, and hardened release supply-chain workflow.

### Highlights

- Migrated CLI/API usage to generated REST client flows with automatic `/api/v1` prefix behavior from base server URL.
- Removed legacy `smith ctl ...` command expectations from docs and examples in favor of top-level resources.
- Added context-level CLI output defaults and rendering support for `text`, `json`, `yaml`, and `table`.
- Added context-level CLI feature flags, including `api`, with explicit enablement guidance.
- Expanded integration lifecycle support (`install`, `upgrade`, `uninstall`) and documented secure Helm value injection via environment-bound flags.
- Added `smith-bootstrap` one-shot bootstrap job for document backfill and optional auth bootstrap.
- Added Keycloak auth bootstrap support (realm/client provisioning, runtime-secret writeback, optional local user provisioning).
- Added local sign-in support in login UX and API session metadata for dynamic sign-in method discovery.
- Added async backup and restore service support.
- Hardened release delivery with evidence artifacts, SBOM/provenance attestations, signatures, and release-pipeline reliability fixes.
- Re-consolidated documentation under `docs/` and restored the broader operational/developer corpus to the canonical docs tree.

### Included Changes

- `c609d97` - `fix(client): strip /v1/ from client paths, let base URL carry version prefix`
- `2a41f99` - `fix(console): resolve WCAG contrast violations and gate onboarding redirects behind feature flag`
- `3cc8f4e` - `feat: async backup and restore service` (PR #293)
- `d8c3ae8` - `frontend: improve responsive shell with helios-inspired styling` (PR #294)
- `2382955` - `fix(console): redirect loop for unauthenticated routes`
- `4da1f37` - `feat(cli): migrate to generated REST client`
- `d1d8018` - `feat(cli): migrate API control and auth bootstrap`
- `b650187` - `feat(platform): land migration and workflow updates`
- `c47dac3` - `feat(release): add attestations, signatures, and hardened base overrides`
- `ddff973` - `ci(release): disable sbom action release uploads`

### Notes

- Settings secrets remain write-only from API/UI perspective: values can be created/rotated but are not returned in plaintext.
- Provider profiles cannot reference missing secrets, and referenced secrets/profiles cannot be deleted until dependencies are removed.
- Chat functionality is gated behind `SMITH_FEATURE_CHAT_ENABLED` in `smith-api`; the standalone `smith-chat` service was never built.

## v0.9.0

Release date: 2026-03-30

This minor release finalizes API route consolidation and integration runtime cleanup before the `0.10.x` migration wave.

### Highlights

- Consolidated API route registration under a consistent `/v1` prefix.
- Added `provider-github` into local build/deploy pipelines.
- Removed chat component references from Helm environment profiles.
- Preserved PRD acceptance criteria through refinement workflows.

### Included Changes

- `99d19ac` - `refactor(api): consolidate all routes under /v1/ prefix`
- `4daa429` - `feat(build): add provider-github to local build and deploy pipeline`
- `d9b05eb` - `feat(helm): remove chat component from all environments`
- `ebaa857` - `feat(prd): preserve acceptance criteria during refinement`

### Notes

- `v0.9.0` is a minor release because it changes API surface organization and deployment composition, not just dependency-only maintenance.

## v0.8.1

Release date: 2026-03-30

This patch release completes Go client endpoint coverage.

### Highlights

- Added typed client coverage for all major Smith API surfaces (documents, projects, providers, secrets, credentials, audit/cost, GitHub App flows, users, onboarding, environment presets, PRD delivery, and loop cleanup).
- Kept module import workflow stable as `github.com/callmeradical/smith`.

### Included Changes

- `feat(client): complete API coverage for Go client` (PR #280)

### Notes

- Full compare: `https://github.com/callmeradical/smith/compare/v0.8.0...v0.8.1`

## v0.8.0

Release date: 2026-03-30

This minor release introduces persistent issue tracking, issue-oriented RPC APIs, and publishable client improvements.

### Highlights

- Added PostgreSQL + Garage/S3-backed issue persistence (`IssueStore`, `smith_issues`, `smith_issue_decisions`) for reconciliation durability.
- Added gRPC issue RPCs: `ReconcileIssue`, `ReportIssueEffects`, `ListOpenIssues`, `GetIssue`, and `CloseIssue`.
- Expanded publishable Go client support, including issue HTTP methods and a gRPC dial helper.
- Completed GitHub App migration and issue-provider workflow integration.
- Removed legacy chat interface/backend from active runtime.

### Included Changes

- `feat: complete GitHub App migration and issue-provider workflows` (PR #272)
- `Remove chat interface and standalone chat backend` (PR #274)
- `feat(auth): GitHub device flow token exchange` (PR #278)
- `feat: issue persistence, gRPC RPCs, Go client, publishable module` (PR #279)

### Notes

- Full compare: `https://github.com/callmeradical/smith/compare/v0.7.0...v0.8.0`

## v0.7.0

Release date: 2026-03-25

This minor release hardens PRD lifecycle execution/reliability, re-scopes public docs to user-facing pages with legal-policy coverage, and advances chart/image/frontend/docs defaults to the `0.7.x` line.

### Highlights

- Hardened PRD lifecycle orchestration and stateless loop completion reliability with stronger delivery visibility.
- Enforced tests-first PRD story build policy in replica workflows.
- Scoped PRD story IDs by project and excluded runtime skill mounts from loop completion commits.
- Expanded PRD architecture docs for lifecycle traceability, provider auth modes, and integrations connector design.
- Archived internal documentation into `internal-archive/`, relocated Swagger docs under `pkg/swaggerdocs`, and repaired API Swagger import paths.
- Restored curated public docs navigation (including legal pages) while removing internal task-flow content from the public site.
- Updated `skills/dev-browser` dependency set (`hono`, `@hono/node-server`, `qs`, `rollup`, `esbuild`, `vitest`) through Dependabot updates.
- Bumped chart/image/frontend/docs defaults to `v0.7.0` for release consistency.

### Included Changes

- `eae4751` - `fix(api): scope PRD story IDs by project`
- `7f3f99f` - `fix(completion): exclude runtime skill mounts from loop commits`
- `5bc886d` - `feat(replica): enforce tests-first PRD story build policy`
- `7109688` - `docs(prd): define integrations connector architecture`
- `df99904` - `docs(prd): add provider auth modes runtime design`
- `8363527` - `docs(prd): define lifecycle traceability and ID contract`
- `50bae26` - `feat(prd-lifecycle): harden orchestration and delivery visibility`
- `7b7f6e0` - `feat(prd-lifecycle): harden stateless loop completion reliability`
- `5df92a5` - `build(deps): bump hono from 4.11.1 to 4.12.9 in /skills/dev-browser (#246)`
- `d51fb80` - `build(deps): bump @hono/node-server in /skills/dev-browser (#247)`
- `359ebbd` - `build(deps): bump qs from 6.14.0 to 6.14.2 in /skills/dev-browser (#248)`
- `35a509b` - `build(deps-dev): bump rollup in /skills/dev-browser (#249)`
- `247ec57` - `build(deps): bump esbuild and vitest in /skills/dev-browser (#250)`
- `a1c6ebc` - `docs: archive all documentation and relocate swaggerdocs to pkg/`
- `d8c50d9` - `test: relocate PRD authoring fixtures from docs/ to test/fixtures/`
- `94a4196` - `fix(api): point swagger import to pkg/swaggerdocs`
- `4e1685b` - `fix(docs): restore public pages with curated docs navigation`
- `bdb2fe1` - `fix(docs): restrict public site to user-facing pages`
- `70afd36` - `fix(docs): remove task flow page from public site`
- `a4fd725` - `docs: track legal pages under docs directory`

### Notes

- `v0.7.0` is a minor release because it combines runtime-policy hardening, PRD lifecycle reliability improvements, and public documentation scope changes in addition to version-line advancement.

## v0.6.0

Release date: 2026-03-23

This minor release refactors CLI architecture to consolidate operator and replica command surfaces under the `smith` binary and aligns release/version metadata to the `0.6.x` line.

### Highlights

- Consolidated control and replica runtime flows under `internal/cli` and wired command entrypoints through `cmd/smith`.
- Migrated release artifacts from `smithctl-*` binaries to `smith-*` binaries in the release workflow.
- Updated CLI/runtime docs and acceptance scripts to reflect the unified `smith` command surface.
- Bumped chart/image/frontend/docs defaults to `v0.6.0` for release consistency.

### Notes

- `v0.6.0` is a minor release because it delivers structural CLI consolidation and coordinated release packaging changes in addition to version-line advancement.

## v0.5.0

Release date: 2026-03-22

This minor release closes open frontend security advisories by upgrading the Vite toolchain and pinning patched transitive dependencies, while advancing chart/image/docs/frontend defaults to the `v0.5.0` line.

### Highlights

- Remediated `GHSA-67mh-4wv8-2f99` by upgrading `vite` to `6.4.1` (bringing `esbuild` to `0.25.12`).
- Remediated `GHSA-pxg6-pf52-xh8x` by overriding transitive `cookie` to `0.7.2`.
- Patched `CVE-2026-33186` across `smith-api`, `smith-core`, and `smith-replica` with `google.golang.org/grpc v1.79.3` in shipped binaries.
- Patched `CVE-2026-32767` in `smith-console` by ensuring upgraded runtime packages (`libexpat` and related Alpine libs) are present in the final image layer.
- Updated Svelte build tooling to compatible secure versions (`@sveltejs/kit@2.55.0`, `@sveltejs/vite-plugin-svelte@6.2.4`).
- Bumped chart/image/frontend/docs defaults to `v0.5.0` for release consistency.

### Notes

- `v0.5.0` is a minor release because it combines frontend and container security hardening with coordinated baseline/toolchain updates across release metadata and deployment defaults.

## v0.4.3

Release date: 2026-03-20

This patch release adds repository hygiene for local generated outputs and advances version defaults to keep release metadata aligned on the `0.4.x` line.

### Highlights

- Added ignore rules for local generated outputs (`dist/` and `cmd/smith/.smith/prompts/*.md`).
- Bumped chart/image/frontend/docs defaults to the `v0.4.3` patch line for release consistency.

### Notes

- `v0.4.3` is a patch release because it focuses on release-hygiene and version-reference alignment without introducing new runtime features.

## v0.4.2

Release date: 2026-03-20

This patch release continues post-`v0.4.0` dependency maintenance by updating frontend transitive dependencies while preserving runtime behavior.

### Highlights

- Updated frontend transitive dependency `flatted` in `/frontend` from `3.4.1` to `3.4.2`.
- Bumped chart/image/frontend/docs defaults to the `v0.4.2` patch line for release consistency.

### Included Changes

- `f49b13a` - `build(deps-dev): bump flatted from 3.4.1 to 3.4.2 in /frontend`
- `5fe7d63` - `Merge pull request #206 from callmeradical/dependabot/npm_and_yarn/frontend/flatted-3.4.2`

### Notes

- `v0.4.2` is a patch release because it contains dependency maintenance and version-reference alignment only.

## v0.4.1

Release date: 2026-03-20

This patch release promotes dependency maintenance updates after `v0.4.0`, keeping runtime behavior stable while pulling in the latest indirect parser fix.

### Highlights

- Updated indirect Go dependency `github.com/buger/jsonparser` from `v1.1.1` to `v1.1.2`.
- Bumped chart/image/frontend/docs defaults to the `v0.4.1` patch line for release consistency.

### Included Changes

- `121be38` - `build(deps): bump github.com/buger/jsonparser from 1.1.1 to 1.1.2`
- `48306b5` - `Merge pull request #205 from callmeradical/dependabot/go_modules/github.com/buger/jsonparser-1.1.2`

### Notes

- `v0.4.1` is a patch release because it contains dependency maintenance and version-reference alignment only.

## v0.3.1

Release date: 2026-03-18

This patch release follows `v0.3.0` by gating unfinished console/runtime surfaces behind feature flags so incomplete experiences stay hidden by default while current operator workflows remain intact.

### Highlights

- Gated unfinished UI routes and related navigation affordances behind runtime-config feature flags.
- Preserved the existing assistant/chat flow while reducing accidental exposure to in-progress surfaces.

### Included Changes

- `6aff1ed` - `feat(console): gate unfinished runtime surfaces with configmap flags`
- `7d444ac` - `Merge pull request #196 from callmeradical/feature-flags-gating`

### Notes

- `v0.3.1` is a patch release because it tightens default visibility/guardrails without introducing new public API contracts.

## v0.2.0

Release date: 2026-03-15

This release advances Smith beyond the initial `v0.1.0` baseline with a broader `smithctl` configuration workflow, stronger local/CI validation, and a simplified docs toolchain that no longer requires a host Python runtime.

### Highlights

- Added `smithctl` configuration command scaffolding plus YAML config inspection and context management commands for listing, selecting, setting, renaming, and deleting contexts.
- Expanded automated coverage around config/runtime resolution and frontend helper behavior.
- Standardized CI on `mise` across the workflow and moved the Zensical docs build into a dedicated container.
- Added and documented a docs lifecycle workflow for planning and PRD trigger validation.
- Tightened build/runtime container setup across console, chat, and replica images.
- Fixed the API image build context so generated Swagger docs are available during container builds.
- Repaired local build/deploy workflow regressions and restored the vCluster pre-release gate configuration.

### Included Changes

- `632572e` - `feat(config): add command scaffolding`
- `673952e` - `feat(config): add YAML config view`
- `fb26961` - `feat(config): add context listing commands`
- `7be5a94` - `feat(config): add use-context command`
- `e9227b1` - `feat(config): add set-context command`
- `6eaf813` - `feat(config): add context rename and delete`
- `d9dc730` - `feat(docs): add docs lifecycle workflow`
- `147cb36` - `ci(workflows): standardize jobs on mise`
- `2a819c3` - `build(docs): containerize zensical tooling`
- `78908ec` - `fix(docker): include generated swagger docs`

### Notes

- `v0.2.0` is a minor release because the range since `v0.1.0` adds new user-facing `smithctl` capabilities rather than only internal fixes.
- The docs build now depends on Docker for the Zensical container path instead of a host-installed Python/Zensical toolchain.
- This tag also includes the follow-on fixes required to keep local image builds and the vCluster pre-release workflow healthy.

## v0.1.0

Release date: 2026-03-14

This is the first tagged Smith release. There was no earlier semver tag in the repository, so `v0.1.0` captures the current `main` baseline at commit `c4c6b2a`.

### Highlights

- Added a reusable Go API client under `pkg/client/v1`, generated gRPC/protobuf definitions under `proto/v1`, Swagger artifacts, and a dedicated `smith-mcp` entrypoint for tool-based integrations.
- Completed end-to-end loop execution plumbing across the API, CLI, and replica paths, with stronger protocol and webhook test coverage.
- Added PRD authoring and readiness validation workflows for JSON and markdown, including canonical markdown import/export support.
- Added a release workflow that builds and publishes `smithctl` binaries for supported platforms.
- Expanded operator documentation, including `smithctl` installation/usage, PRD authoring, loop ingress, release gates, and operational runbooks.

### Included Merges

- PR #169, merged in commit `c4c6b2a`: API client library, Swagger, and MCP server.
- PR #168, merged in commit `d70ff4b`: loop execution completion.
- PR #167, merged in commit `a9a0382`: PRD authoring and readiness validation.
- PR #164, merged in commit `547ef6a`: stable short hash ID generation.
- PR #155, merged in commit `6fafacf`: `smithctl` end-to-end workflow.

### Addressed Tasks Confirmed In Local Metadata

- `td-4617fd` - Decouple API client, add Swagger and MCP server.
- `td-040379` - Pre-release system gate (vCluster + non-vCluster parity).
- `td-6de678` - Interactive terminal attach for active loops.
- `td-c38e55` - Helm environment overlays and profiles.
- `td-e0abfb` - Backup/restore and disaster recovery validation.

### Notes

- The release version starts at `v0.1.0` because the repository had no existing git tags, and local version defaults already reference the `0.1.x` line.
- Task references above are limited to items I could confirm from local `td` metadata or the traceability documentation.
