# Local Quickstart: Deploy and Run a Loop

This quickstart is copy/paste oriented for a fresh local machine.

## 1. Prerequisites and Bootstrap

```bash
mise run doctor
mise run bootstrap
```

If `mise run doctor` fails, follow the remediation lines printed in output.

## 2. Set Up Doppler (one-time)

```bash
doppler login
doppler setup --project smith --config dev
```

## 3. Start Local Cluster and Deploy Smith

```bash
mise run cluster:up
mise run cluster:health
mise run build
mise run deploy:local:doppler
```

This fetches secrets from Doppler and runs the full bootstrap + deploy flow.

<details>
<summary>Legacy: manual env file (deprecated)</summary>

```bash
set -a && source ~/.smith/.env && set +a
mise run deploy:local:doc-storage
```
</details>

`deploy:local:doc-storage` enforces the bootstrap order automatically:

1. pre-deploy secret sync (`--skip-garage`)
2. Helm upgrade + rollout
3. post-deploy Garage bootstrap (`--skip-secrets`)

Manual script invocation remains available when you need custom flags.

By default this target runs in idempotent mode (no forced rollout-id mutation, no forced rollout restarts). If you intentionally want to force rollout restarts, override flags:

```bash
SMITH_FORCE_HELM_ROLLOUT_ID=true SMITH_FORCE_ROLLOUT=true mise run deploy:local:doc-storage
```

`mise run cluster:up` now targets the current `kubectl` context by default, which fits Docker Desktop Kubernetes well. `mise run deploy:local` builds the Smith images locally and skips k3d import unless you intentionally use `mise run cluster:up:k3d` or `mise run cluster:up:vcluster`.

For an isolated disposable cluster instead of Docker Desktop Kubernetes:

```bash
mise run cluster:up:k3d
```

For the explicit nested vCluster test path:

```bash
mise run cluster:up:vcluster
```

## 3. Expose API and Console Locally

In a separate terminal:

```bash
kubectl -n smith-system port-forward svc/smith-smith-api 8080:8080
kubectl -n smith-system port-forward svc/smith-smith-console 3000:3000
```

Keep this running while issuing `smith` commands.

Verify control-plane deployments (including retention daemon):

```bash
kubectl get deployments -n smith-system
kubectl get deployment smith-smith-daemon -n smith-system
```

Auth/API sanity checks (new terminal):

```bash
curl -sS http://127.0.0.1:8080/v1/auth/session
curl -sS http://127.0.0.1:3000/readyz
```

If you run the Vite dev server (`npm --prefix frontend run dev`), use a separate API port forward to avoid local ingress collisions:

```bash
kubectl -n smith-system port-forward svc/smith-smith-api 9080:8080
SMITH_API_PROXY_TARGET=http://127.0.0.1:9080 npm --prefix frontend run dev
```

Optional local sign-in check (if local auth user is configured):

```bash
curl -i -sS -X POST http://127.0.0.1:8080/v1/auth/local/sign-in \
  -H 'Content-Type: application/json' \
  -d '{"username":"local-admin","password":"<password>","remember_me":true}'
```

## 4. Create and Inspect a Sample Loop

```bash
smith --server http://127.0.0.1:8080 --output json loop create \
  --title "Quickstart loop" \
  --description "Validate local mise workflow" \
  --source-type interactive \
  --source-ref terminal/quickstart-01
```

Capture the returned `loop_id`, then:

```bash
smith --server http://127.0.0.1:8080 --output json loop get <loop_id>
smith --server http://127.0.0.1:8080 --output json loop logs <loop_id>
```

## 5. Run Local Validation Suites

```bash
mise run test:matrix
mise run test:frontend
mise run test:acceptance
mise run cluster:up:vcluster
./scripts/integration/test-watch-reconcile.sh
```

`mise run test:matrix` writes reproducible artifacts under `SMITH_TEST_ARTIFACTS_DIR` (default `/tmp/smith-test-artifacts`).

## 6. Stop and Clean Up

```bash
mise run undeploy
mise run cluster:down
```

If you only changed daemon policy/runtime and want a targeted restart:

```bash
mise run component:deploy daemon
```

## Troubleshooting

- `kubectl cannot reach a cluster context`:
  - run `mise run cluster:up`, then `mise run cluster:health`.
- `missing required command` in doctor:
  - run `mise run bootstrap` and re-run `mise run doctor`.
- API calls fail on `127.0.0.1:8080`:
  - verify `kubectl port-forward` is active for the matching service.
- e2e/integration failures:
  - inspect the artifact path printed by mise tasks.
