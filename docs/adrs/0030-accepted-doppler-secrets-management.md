# ADR-0025: Adopt Doppler for Secrets Management

## Status

Accepted

## Context

Smith manages ~20 secrets across four disconnected mechanisms: `~/.smith/.env` files for local dev, `--set-string` Helm flags for local deploys, pre-created K8s Secrets for staging/prod, and GitHub organization secrets for CI/CD. This is error-prone, hard to audit, and requires manual coordination across environments.

## Decision

Adopt Doppler as the single source of truth for all secrets. One Doppler project per repository (`smith`, `smith-console`) with environment configs (`dev`, `staging`, `prod`).

### Integration Points

- **Local dev**: `doppler run -- mise run deploy:local` injects secrets as env vars
- **CI/CD**: `DopplerHQ/secrets-fetch-action` replaces multiple GitHub org secrets with one `DOPPLER_TOKEN`
- **Kubernetes**: Doppler Kubernetes Operator syncs secrets into native K8s Secrets via `DopplerSecret` CRDs
- **Helm chart**: Optional `doppler.enabled` flag — when true, chart creates `DopplerSecret` resources; when false, existing manual flows work unchanged

### What Doesn't Change

- Go application reads secrets from environment variables (no Doppler SDK dependency)
- Helm templates reference K8s Secrets via `secretKeyRef` (same as today)
- The secret key names inside K8s Secrets remain the same

## Consequences

- Developers need the Doppler CLI installed (`mise run doctor` checks for it)
- One `DOPPLER_TOKEN` GitHub secret replaces `SSH_PRIVATE_KEY`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`
- `~/.smith/.env` is deprecated but still works as a fallback
- Doppler free tier supports up to 5 team members, unlimited projects/configs
