# ADR 0040: Keycloak as OIDC Identity Provider

- Status: Accepted
- Date: 2026-04-01
- Related commits: `d1d8018`

## Context

Smith originally relied on GitHub OAuth for user authentication, which coupled the auth flow directly to GitHub's endpoints and required every operator to register a GitHub OAuth App. This created several problems:

1. **Provider lock-in**: auth was hardcoded to GitHub OAuth endpoints, making it impossible to use alternative identity providers (corporate SSO, self-hosted IdP).
2. **Local development friction**: GitHub OAuth requires publicly reachable callback URLs or ngrok-style tunnels for local dev, adding setup burden.
3. **No standard OIDC**: GitHub's OAuth implementation is not fully OIDC-compliant (no `id_token`, non-standard claims), which limited session/identity semantics.
4. **Multi-environment divergence**: each environment needed its own GitHub OAuth App registration, and the auth configuration was not portable across local/staging/prod.

The auth layer needed to support standard OIDC while remaining pluggable for environments that prefer direct GitHub OAuth.

## Decision

Adopt Keycloak as the default OIDC identity provider for staging and production environments, with an idempotent bootstrap job that provisions the realm, client, and local user.

Specifically:

- **smith-bootstrap** runs as a Helm hook job with `--with-auth-bootstrap`. It provisions a Keycloak realm (`smith`), client (`smith-console`), and local operator user idempotently via Keycloak's Admin REST API.
- **OIDC-generic auth flow**: smith-api's OAuth endpoints (`/v1/auth/oidc/*`) are wired to standard OIDC endpoints (authorize, token, userinfo) configured via environment variables. The same code path works for Keycloak, GitHub, or any OIDC-compliant provider.
- **Claim mapping is configurable**: `SMITH_AUTH_OAUTH_USER_ID_CLAIM` (default `sub`) and `SMITH_AUTH_OAUTH_LOGIN_CLAIM` (default `preferred_username`) allow each provider's claim schema to map correctly.
- **Keycloak runs in-cluster**: deployed as a StatefulSet in `smith-system` namespace, with admin credentials in `smith-keycloak-admin` secret.
- **Local dev retains flexibility**: local environments can use either Keycloak (via `local-keycloak-bootstrap.yaml` overlay) or direct GitHub OAuth, or local-auth (username/password) without any external IdP.
- **Bootstrap writes back to runtime secret**: after provisioning the Keycloak client, the bootstrap job writes the generated client secret and OIDC endpoint URLs into the `smith-runtime-external` Kubernetes Secret so smith-api picks them up on startup.

## Consequences

- Staging and production auth is decoupled from GitHub. Any OIDC provider can be swapped in by changing environment variables.
- Local dev gains a zero-external-dependency auth path (in-cluster Keycloak or local-auth).
- Keycloak adds an operational dependency: a StatefulSet, persistent volume, and admin credentials to manage.
- The bootstrap job must be idempotent — it runs on every `helm upgrade` and must tolerate pre-existing realm/client/user state.
- GitHub OAuth remains supported as a direct provider (useful for local dev or environments that prefer it), but is no longer the default for cluster deployments.

## Related ADRs

- ADR-0022 (Persisted User Identity and Auth Sessions)
- ADR-0006 (Provider Credentials in Kubernetes Secrets)
- ADR-0036 (Migrate from PATs to GitHub App Authentication)
