# ADR-0027: Consolidate Infrastructure Artifacts Under infra/

## Status
Accepted

## Context
Dockerfiles lived in `docker/`, the Helm chart in `helm/`, and the bake file
at the repository root — scattered infrastructure files with no clear ownership
boundary. `infra/dev-environment/` (Terraform) already existed as a partial
precedent.

## Decision
Move `docker/` to `infra/docker/`, `helm/` to `infra/helm/`, and
`docker-bake.hcl` to `infra/`. All deployment and infrastructure artifacts
live under the `infra/` directory.

## Consequences
- All `mise.toml`, CI workflow, and acceptance test path references updated.
- Clear separation between application source and infrastructure.
- `infra/` is the single directory to review for any deployment change.
