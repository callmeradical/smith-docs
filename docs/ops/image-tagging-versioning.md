# Image Tagging and Versioning Strategy

## Tag Types

- Semver release tag:
  - `vMAJOR.MINOR.PATCH` (example: `v0.7.0`)
  - immutable, promoted for production Helm values
- Commit SHA tag:
  - `sha-<git_sha>` (example: `sha-a1b2c3d`)
  - immutable, used for CI verification and canary deployment
- Branch preview tag:
  - `branch-<sanitized_branch>` (example: `branch-main`)
  - mutable, non-production preview only

## Helm Compatibility Rules

- Chart defaults pin all control-plane images to semver tags.
- Production overlays should use semver or SHA tags only.
- Branch tags are allowed only in local/stage experimentation.
- Mixed-version deployments are supported only within the same minor line unless explicitly tested.

## Version Matrix (MVP)

| Chart Version | core/api/console Default Tag | Compatibility |
| --- | --- | --- |
| `0.7.x` | `v0.7.0` (or newer `v0.7.x`) | fully supported |
| `0.7.x` | `sha-*` built from `0.7.x` branch | supported for CI/canary |
| `0.7.x` | `branch-*` | non-prod only |

## Rollback Guidance

- Rollback targets must use previously published immutable tags (`v*` or `sha-*`).
- Avoid rollback to mutable `branch-*` tags.
- Helm rollback should pair chart revision with image tags that were deployed together in release metadata.

## CI Publish Expectations

- Every merged commit publishes:
  - `sha-<git_sha>`
  - optional `branch-<branch>`
- Release workflow publishes:
  - semver tags (`v*`)
- Pipeline file: `.github/workflows/images-build-publish.yml`
- Published repositories: `ghcr.io/callmeradical/smith-core`, `ghcr.io/callmeradical/smith-replica`, `ghcr.io/callmeradical/smith-console`
- Trivy vulnerability scanning runs before publish and blocks on high/critical findings.
- Publish step emits a multi-arch manifest list for `linux/amd64` and `linux/arm64`.

## Build Targets

- Core image Dockerfile target: `infra/docker/services.Dockerfile` (`--target core`, builds `./cmd/smith-core` and exposes `/healthz` + `/readyz` on `:8081`).
- Replica image Dockerfile: `infra/docker/replica.Dockerfile` (builds `./cmd/smith` and runs `smith replica run` for Job startup).
- Default runtime base for service images: `gcr.io/distroless/static-debian12:nonroot` (configurable via `SMITH_RUNTIME_BASE_IMAGE` + `SMITH_RUNTIME_USER`).
- Default runtime base for skills seed image: `alpine:3.20` (configurable via `SMITH_SKILLS_BASE_IMAGE` + `SMITH_SKILLS_USER`).

## Docker Hardened Images Rollout

- `infra/docker-bake.hcl` now supports hardened base-image overrides without changing Dockerfiles.
- Example migration (service + skills):

```bash
SMITH_RUNTIME_BASE_IMAGE=dhi.io/debian-base:bookworm \
SMITH_SKILLS_BASE_IMAGE=dhi.io/alpine-base:3.22 \
mise run image:build
```

- Keep `replica` on its current toolchain-heavy base until hardened-base compatibility is validated for Codex/Claude/mise workflows.
