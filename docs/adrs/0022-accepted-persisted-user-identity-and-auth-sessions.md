# ADR 0021: Persisted User Identity and Auth Sessions

- Status: Accepted
- Date: 2026-03-27
- Related commits: `pending`

## Context

GitHub OAuth sign-in introduced authenticated user workflows, but session/user handling was historically transient and insufficient for durable profile state, audit attribution, and stable onboarding behavior across API restarts.

## Decision

Promote user identity to a first-class persisted control-plane concept and bind auth sessions to persisted users.

- Persist `User` records sourced from GitHub identity.
- Persist `AuthSession` records with TTL/expiry semantics.
- Resolve authenticated context from persisted session/user before transient fallback behavior.
- Expose canonical identity contracts via `/v1/auth/session` and `/v1/users/me`.
- Restrict profile writes to editable user fields; provider-managed identity fields remain immutable via profile API.

## Consequences

- Authentication state becomes restart-resilient and more predictable.
- Audit trails can attribute actions to stable user IDs.
- Identity model complexity increases (store init, migration behavior, session cleanup).
- Existing consumers must align with canonical `user` payload contracts.

## Related ADRs

- ADR-0006
- ADR-0008
- ADR-0016
