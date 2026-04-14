# Local Development Reference

This page describes the current mise-first local development workflow. For the canonical contributor checklist, git hooks, and frontend commands, start with [Contributing to Smith](contributing.md).

## Principles

- Use `mise run` as the default command surface.
- Prefer deterministic, repeatable local validation over ad hoc shell sequences.
- Use the repo-managed git hooks and `act`-backed local CI flow.
- Keep quickstart guidance separate from deeper environment reference material.

## Standard Entry Points

### Environment and Tooling

- `mise run doctor`
  - Validate required local tools and fail fast on missing dependencies.
- `mise run bootstrap`
  - Install or prepare the local dependencies used by Smith workflows.
- `mise run hooks:install`
  - Install the repository-managed git hooks.

### Cluster Lifecycle

- `mise run cluster:up`
  - Start the default local environment on the current `kubectl` context.
- `mise run cluster:up:k3d`
  - Start a disposable `k3d + etcd` environment.
- `mise run cluster:up:vcluster`
  - Start the explicit `k3d + vcluster + etcd` compatibility environment.
- `mise run cluster:health`
  - Verify the current cluster, namespace, and etcd health.
- `mise run cluster:down`
  - Tear down the default local environment resources.
- `mise run cluster:reset`
  - Recreate the cluster stack from scratch.

### Build and Deploy

- `mise run build`
  - Build local artifacts used by the local cluster workflow.
- `mise run deploy:local`
  - Build and deploy Smith into the active cluster, importing images only for `k3d`.
- `mise run deploy:local:doc-storage`
  - Ordered local deploy path for in-cluster Postgres + Garage: pre-deploy secret sync, Helm deploy, then post-deploy Garage bootstrap.
- `mise run component:deploy daemon`
  - Build/load/restart only `smith-daemon` for retention-policy iteration without full stack redeploy.
- `mise run undeploy`
  - Remove the local deployment from the cluster.

### Validation

- `mise run test`
  - Run the default local test workflow (`test:unit`, `test:frontend`, `test:acceptance`).
- `mise run test:matrix`
  - Run unit + fixture + e2e matrix with standardized artifacts.
- `mise run test:matrix:e2e`
  - Run just the e2e slices from the matrix workflow.
- `mise run test:frontend`
  - Run the frontend/browser test workflow.
- `./scripts/integration/test-watch-reconcile.sh`
  - Run the vCluster-backed integration watch/reconcile validation.
- `mise run ci:act`
  - Run the full local CI flow through `act`.

## Recommended Local Flow

For a fresh local environment:

```bash
mise run doctor
mise run bootstrap
mise run hooks:install
```

For local deployment work:

```bash
mise run cluster:up
mise run cluster:health
mise run build
mise run deploy:local
```

For local document-storage deployment work (`postgres-garage` overlay + env file):

```bash
set -a
source ~/.smith/.env
set +a
mise run deploy:local:doc-storage
```

`deploy:local:doc-storage` defaults to idempotent behavior (no forced rollout-id mutation and no forced rollout restart). Override only when you intentionally want restarts:

```bash
SMITH_FORCE_HELM_ROLLOUT_ID=true SMITH_FORCE_ROLLOUT=true mise run deploy:local:doc-storage
```

For local validation:

```bash
mise run test:matrix
mise run test:frontend
mise run test:acceptance
mise run cluster:up:vcluster
./scripts/integration/test-watch-reconcile.sh
mise run ci:act
```

For frontend-only work:

```bash
npm --prefix frontend install
npm --prefix frontend run build
npm --prefix frontend run check
```

## Related Docs

- [Contributing to Smith](contributing.md)
- [Local Quickstart](make-local-quickstart.md)
- [Local Integration Environment](../ops/local-integration-environment.md)
