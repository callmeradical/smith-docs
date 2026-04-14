# Security Overview

This document describes the authentication, authorization, and credential management model for smith.

## Authentication Flows

Smith supports three authentication methods, configured at the operator level. The auth path is OIDC-generic by design (GUARDRAILS SIGN #33): identity resolution uses configurable claim mapping (`SMITH_AUTH_OAUTH_USER_ID_CLAIM`, `SMITH_AUTH_OAUTH_LOGIN_CLAIM`) so the same code path works with GitHub OAuth, Keycloak, or any OIDC-compliant provider.

### 1. OIDC / Keycloak (production default)

The primary auth path for staging and production. Keycloak acts as the OIDC Identity Provider.

- **Start:** `GET /v1/auth/oidc/start` redirects to the configured authorize URL with `response_type=code` and `scope=openid profile email`.
- **Callback:** `GET /v1/auth/oidc/callback` validates the OAuth state parameter using constant-time comparison (`crypto/subtle.ConstantTimeCompare`), exchanges the authorization code for an access token, and fetches the userinfo endpoint.
- **Claim resolution:** The userinfo payload is parsed with configurable claim names. It tries the configured claim first, then falls back: `sub` for user ID, `preferred_username` for login. This allows Keycloak payloads to work without code changes.
- **Session creation:** On success, a session is persisted via `PutAuthSession` with a configurable TTL (default 24 hours). The session ID is set as an `HttpOnly`, `Secure`, `SameSite=Lax` cookie named `smith_session`.

### 2. GitHub OAuth (local development)

Used for local development or environments where Keycloak is not deployed.

- **Start:** `GET /v1/auth/github/start` redirects to `https://github.com/login/oauth/authorize` with `scope=read:user`.
- **Callback:** `GET /v1/auth/github/callback` validates the state cookie, exchanges the code at GitHub's token endpoint, and fetches `https://api.github.com/user`.
- **User allowlist:** If `allowedGitHubLogins` is configured, only listed GitHub usernames can authenticate. Denied logins produce an audit record with action `github-oauth-sign-in-denied`.
- **User persistence:** GitHub identity is upserted via `UpsertUserByGitHubIdentity`, binding the GitHub user ID and login to a smith user.

### 3. Operator Token (bearer token)

A static bearer token set via `SMITH_OPERATOR_TOKEN`. When set, API requests must include `Authorization: Bearer <token>`. When unset, the API is open (suitable only for local development behind a secure network).

Authorization check order (`helpers_common.go:authorized`):
1. Valid GitHub/OIDC session cookie -- allow.
2. If no operator token configured -- allow all.
3. Bearer token matches `SMITH_OPERATOR_TOKEN` -- allow.

### 4. Token Exchange

`POST /v1/auth/token/exchange` accepts a `github_token`, validates it against GitHub's user API, upserts the user, and returns a smith session token. This enables programmatic access from CLI tools without a browser-based OAuth flow.

### 5. Local Sign-In

`POST /v1/auth/local/sign-in` accepts a username/password for environments using local operator credentials. Produces audit records for all sign-in attempts.

## Session Management

Sessions are implemented in `githubOAuthSessionStore` with:

- **State tokens:** 32-byte cryptographic random values (`crypto/rand`), base64url-encoded. State TTL defaults to 10 minutes.
- **Session TTL:** Defaults to 24 hours. Configurable via `SMITH_AUTH_SESSION_TTL`. "Remember me" extends TTL to a separate configurable value.
- **Expiration cleanup:** Expired states and sessions are garbage-collected on every store operation.
- **Sign-out:** `DELETE /v1/auth/session` deletes the persisted auth session and clears the session cookie.

All authentication events (sign-in, sign-out, failures, denials) produce audit records.

## GitHub App Authentication

Per GUARDRAILS SIGN #21, smith uses GitHub App installation tokens exclusively for repository access.

- **Installation tokens** are short-lived (~1 hour), scoped to the specific GitHub App installation, and auto-expire. The `tokenExchangeFn` callback on `githubAppService` handles the exchange from app ID + installation ID + private key PEM to a usable installation token.
- **No persistent PATs:** SIGN #21 explicitly prohibits Personal Access Token credential flows, storage, or UI. The only PAT path is a legacy fallback for git operations during replica execution, documented in `secret-reference-system.md` as a known gap scheduled for removal.
- **Token issuer tracking:** `svcTokenIssuer()` resolves the issuer identifier (app ID or OAuth client ID) for audit trail correlation.

## Credential Lifecycle

### Kubernetes Secrets (SIGN #6)

All credentials are stored in Kubernetes Secrets managed by Doppler (SIGN #19). The secret reference model (`docs/architecture/secret-reference-system.md`) defines:

| Secret | Keys | Consumer | Purpose |
| --- | --- | --- | --- |
| `smith-runtime` | `git_pat`, `runtime_credentials`, `runtime_credentials_claude` | core + replica Jobs | Git auth and runtime provider auth |
| `smith-documents` | `postgres_password`, `postgres_dsn`, `garage_access_key_id`, `garage_secret_access_key` | api, documents-postgres, Garage | Document storage connectivity |

### Doppler Integration (SIGN #19, #20)

- Secrets are managed in Doppler under project/config scoping: `smith/dev`, `smith/staging`, `smith/prod`.
- Local development uses `doppler run --` to inject secrets.
- Helm charts gate Doppler behind `doppler.enabled` (default: false). When enabled, `DopplerSecret` CRDs sync into native Kubernetes Secrets. Charts must work without Doppler.
- Secret updates propagate to new loops/jobs. Running loops retain values loaded at pod start.

### No Hardcoded Credentials

SIGN #6 prohibits storing secrets in etcd, ConfigMaps, environment files, or code. Preflight validation in the `Unresolved` loop phase verifies required secret presence before transitioning to `Running`.

## Tenant Isolation

Smith enforces tenant isolation through Kubernetes namespace scoping:

- **Dispatch namespace resolution:** `resolveDispatchNamespace()` in `cmd/smith-core/core_dispatch_namespace.go` determines which namespace a loop's replica Job runs in, based on loop metadata with a configurable fallback (`SMITH_NAMESPACE`).
- **RBAC scoping:** Kubernetes Secrets use namespace-scoped RBAC, preventing cross-namespace credential access.
- **Workspace scoping:** All store operations (installations, sessions, users, policies) are scoped to `provider.DefaultWorkspaceID`.

## Related Files

- `cmd/smith-api/handlers_auth_github_oauth.go` -- OAuth/OIDC flows
- `cmd/smith-api/handlers_auth_github_app_service.go` -- GitHub App service
- `cmd/smith-api/handlers_auth_token_exchange.go` -- Token exchange
- `cmd/smith-api/github_webhook_security.go` -- Webhook signature validation
- `cmd/smith-api/helpers_common.go` -- Authorization check
- `docs/architecture/secret-reference-system.md` -- Secret reference model
- `GUARDRAILS.md` -- SIGN #6, #19, #20, #21, #33
