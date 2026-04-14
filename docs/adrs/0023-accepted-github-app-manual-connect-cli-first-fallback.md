# ADR 0022: GitHub App Manual Connect CLI-First Fallback

- Status: Accepted
- Date: 2026-03-27
- Related commits: `pending`

## Context

GitHub App installation callback UX can fail when callback routes are misconfigured or when operator environment differences bypass expected UI proxy paths, blocking onboarding despite a valid installation existing in GitHub.

## Decision

Provide a first-class manual connect fallback path in API and CLI to persist GitHub App installation state without depending on UI callback completion.

- Add manual connect API endpoint (`/v1/integrations/github-app/connect/manual`).
- Add CLI command surface (`smith ctl integration github-app connect --installation-id ...`).
- Keep callback flow as primary UX path, with manual connect as explicit fallback.
- Ensure manual and callback paths write the same canonical installation record shape.

## Consequences

- Operators can recover integration setup even when callback routing is broken.
- Onboarding support burden is reduced by deterministic fallback commands.
- Additional endpoint/command surface requires access control, docs, and parity testing.
- UI needs clear guidance for when to use fallback versus callback path.

## Related ADRs

- ADR-0008
- ADR-0009
- ADR-0020
