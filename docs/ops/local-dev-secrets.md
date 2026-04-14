# Local Developer Secret Management

## Setup (one-time)

```bash
# Install Doppler CLI
brew install dopplerhq/cli/doppler

# Authenticate
doppler login

# Configure project for this directory
cd ~/Dev/smith
doppler setup --project smith --config dev
```

After `doppler setup`, all `doppler run` commands in this directory auto-resolve to `smith/dev` with no flags needed.

## Deploy

```bash
mise run deploy:local:doppler
```

This wraps `mise run deploy:local:doc-storage` with `doppler run`, injecting all secrets as environment variables. The bootstrap script creates Kubernetes Secrets in the cluster from these values.

## Seeding Secrets

Secrets live in the `smith` Doppler project under the `dev` config. Seed them with:

```bash
doppler secrets set SMITH_LOCAL_GIT_PAT="ghp_..."
```

Or in bulk:

```bash
doppler secrets set \
  SMITH_LOCAL_GIT_PAT="..." \
  SMITH_LOCAL_RUNTIME_CREDENTIALS="..." \
  SMITH_LOCAL_RUNTIME_CREDENTIALS_CLAUDE="..."
```

Values can be sourced from 1Password:

```bash
doppler secrets set SMITH_LOCAL_RUNTIME_CREDENTIALS_CLAUDE="$(op item get 'Claude API Key Work' --fields label=credential --reveal)"
```

Or from an existing cluster secret:

```bash
doppler secrets set SMITH_GITHUB_OAUTH_CLIENT_ID="$(kubectl get secret smith-github-oauth -n smith-system -o jsonpath='{.data.client_id}' | base64 -d)"
```

## Sequence

```mermaid
sequenceDiagram
  participant Operator
  participant Doppler
  participant Mise as mise run deploy:local:doppler
  participant K8s as Kubernetes API
  participant Helm

  Operator->>Doppler: doppler setup (one-time)
  Operator->>Doppler: doppler secrets set (seed values)
  Operator->>Mise: mise run deploy:local:doppler
  Mise->>Doppler: doppler run (fetch secrets)
  Doppler-->>Mise: Inject env vars
  Mise->>K8s: Bootstrap secrets + Garage
  Mise->>Helm: Deploy/upgrade Smith
```

---

## Secrets Reference

### Core Credentials (required)

These are the minimum secrets needed for smith to function.

| Doppler Key | Purpose | Source | Notes |
|---|---|---|---|
| `SMITH_LOCAL_GIT_PAT` | GitHub Personal Access Token for cloning repos and pushing branches during loop execution | GitHub Settings > Developer Settings > PATs | Needs `repo` scope. Used by replica jobs for git clone/push/PR creation |
| `SMITH_LOCAL_RUNTIME_CREDENTIALS` | Primary AI provider API key (e.g., OpenAI) for loop execution | Provider dashboard | Injected into replica jobs as the default provider credential |

### AI Provider Keys (optional)

Additional provider credentials for multi-provider setups.

| Doppler Key | Purpose | Source | Notes |
|---|---|---|---|
| `SMITH_LOCAL_RUNTIME_CREDENTIALS_CLAUDE` | Anthropic API key for Claude provider | Anthropic Console or 1Password | Injected as `ANTHROPIC_API_KEY` in replica jobs. Only needed if using Claude as a provider |

### Local Authentication (optional)

Credentials for the built-in local auth flow (username/password login without OAuth).

| Doppler Key | Purpose | Default | Notes |
|---|---|---|---|
| `SMITH_LOCAL_AUTH_USERNAME` | Login username for local auth | `local-admin` | Used with `/v1/auth/local/sign-in` endpoint |
| `SMITH_LOCAL_AUTH_PASSWORD` | Login password | Auto-generated 24-char hex | Bootstrap script generates this if empty. Retrieve from Doppler or cluster secret after first deploy |
| `SMITH_LOCAL_AUTH_DISPLAY_NAME` | Display name shown in console | `Local Operator` | Cosmetic only |

### GitHub OAuth (optional)

Required if you want GitHub-based SSO login instead of local auth. Needs a GitHub OAuth App registered for your callback URL.

| Doppler Key | Purpose | Default | Notes |
|---|---|---|---|
| `SMITH_GITHUB_OAUTH_CLIENT_ID` | OAuth App client ID | — | From GitHub Settings > Developer Settings > OAuth Apps |
| `SMITH_GITHUB_OAUTH_CLIENT_SECRET` | OAuth App client secret | — | From GitHub Settings > Developer Settings > OAuth Apps |
| `SMITH_GITHUB_OAUTH_AUTHORIZE_URL` | Authorization endpoint | `https://github.com/login/oauth/authorize` | Standard GitHub endpoint. Change only for GitHub Enterprise |
| `SMITH_GITHUB_OAUTH_TOKEN_URL` | Token exchange endpoint | `https://github.com/login/oauth/access_token` | Standard GitHub endpoint |
| `SMITH_GITHUB_OAUTH_USER_URL` | User info endpoint | `https://api.github.com/user` | Standard GitHub endpoint |
| `SMITH_GITHUB_OAUTH_REDIRECT_URL` | OAuth callback URL | `http://localhost:8080/auth/callback` | Must match the callback URL registered in your OAuth App |
| `SMITH_AUTH_PROVIDER_LABEL` | Login button label | `GitHub` | Shown on the console login screen |
| `SMITH_AUTH_OAUTH_USER_ID_CLAIM` | OIDC claim for user ID | `sub` | Use `id` for GitHub, `sub` for Keycloak/OIDC |
| `SMITH_AUTH_OAUTH_LOGIN_CLAIM` | OIDC claim for username | `preferred_username` | Use `login` for GitHub, `preferred_username` for Keycloak/OIDC |

### Document Storage (optional)

Required if using the Postgres+Garage document storage backend (`SMITH_DOCUMENT_STORE_BACKEND=postgres-garage`). Not needed if using the default etcd backend.

| Doppler Key | Purpose | Source | Notes |
|---|---|---|---|
| `SMITH_DOCUMENTS_POSTGRES_PASSWORD` | PostgreSQL password for the smith user | Auto-generated by bootstrap | Bootstrap script generates a random 24-char hex if empty |
| `SMITH_DOCUMENTS_POSTGRES_DSN` | Full PostgreSQL connection string | Derived from password | Format: `postgres://smith:<password>@<host>:5432/smith?sslmode=disable` |
| `SMITH_DOCUMENTS_GARAGE_ACCESS_KEY_ID` | Garage S3 access key | Auto-generated by bootstrap | Prefixed with `GK`. Bootstrap creates the key in Garage if it doesn't exist |
| `SMITH_DOCUMENTS_GARAGE_SECRET_ACCESS_KEY` | Garage S3 secret key | Auto-generated by bootstrap | 40-char hex |

---

## What You Actually Need

**Minimum viable local dev** (etcd backend, local auth, single provider):
- `SMITH_LOCAL_GIT_PAT`
- `SMITH_LOCAL_RUNTIME_CREDENTIALS`

**With Claude provider**:
- Add `SMITH_LOCAL_RUNTIME_CREDENTIALS_CLAUDE`

**With GitHub login**:
- Add `SMITH_GITHUB_OAUTH_CLIENT_ID` and `SMITH_GITHUB_OAUTH_CLIENT_SECRET`
- The URL/claim defaults work for standard GitHub OAuth

**With document storage**:
- Add all 4 `SMITH_DOCUMENTS_*` keys (or let bootstrap auto-generate them on first deploy)

**Everything** (full local parity with staging):
- All 19 secrets listed above

---

## Legacy: env file (deprecated)

The previous workflow used `~/.smith/.env` to populate secrets manually. This still works as a fallback but is not recommended for new setups.

1. Export env values into `~/.smith/.env`.
2. Run `scripts/bootstrap-document-storage.sh` to upsert Kubernetes Secrets.
3. Deploy with `mise run deploy:local:doc-storage`.

---

## Staging (AWS Dev)

The staging environment (`smith/stg` in Doppler) is the AWS-hosted dev cluster. It runs the full stack including document storage (Postgres+Garage) and Keycloak for OIDC auth. All 19 secrets are required.

Doppler config: `stg`

Key differences from local dev:
- OAuth points at **Keycloak** (in-cluster), not GitHub
- Document storage (Postgres+Garage) is **always enabled**
- Doppler Kubernetes Operator syncs secrets automatically via `DopplerSecret` CRDs

### Operator Setup (one-time per cluster)

1. Install the Doppler K8s Operator: `helm install doppler-operator doppler/doppler-kubernetes-operator`
2. Create a Doppler Service Token for the `stg` config
3. Create the token secret: `kubectl create secret generic doppler-token-smith -n smith-system --from-literal=serviceToken=dp.st...`
4. Deploy with `doppler.enabled: true` in Helm values (already set in `values/staging.yaml`)

## Production

Same pattern as staging but uses `smith/prd` Doppler config. Requires its own service token and `doppler-token-smith` secret.

## Operational Notes

- `scripts/bootstrap-document-storage.sh` is idempotent for secret upserts, Garage layout checks, and key/bucket verification.
- `mise run deploy:local:doc-storage` defaults to idempotent deploy behavior (no forced rollout).
- See [ADR-0030](../adrs/0030-accepted-doppler-secrets-management.md) for the decision rationale.
