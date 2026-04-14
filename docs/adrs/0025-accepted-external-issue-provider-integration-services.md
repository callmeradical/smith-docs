# ADR 0024: External Issue Provider Integration Services

- Status: Proposed
- Date: 2026-03-28
- Related commits: `pending`

## Context

Issue automation behavior is currently coupled to GitHub transport and mutation details inside `smith-api` handlers. This has accelerated initial delivery but mixes provider-specific concerns (webhook validation, token exchange, issue comments, labels, API error handling) with core workflow decisions (state transitions, readiness checks, loop creation, guardrails).

This coupling increases cost and risk for adding additional issue providers (for example GitLab and Jira), and expands the security surface of core API services with provider credentials.

## Decision

Adopt a service-oriented integration boundary where issue providers run as separate integration services and `smith-api` remains the provider-agnostic workflow orchestrator.

- Keep provider-neutral workflow orchestration in `smith-api` (state machine, readiness validation, policy checks, loop creation/reuse, audit intent).
- Move provider-specific ingress and side effects to separate integration services (starting with GitHub):
  - webhook/event ingestion and authenticity checks
  - provider API context expansion (references/cross-references)
  - provider-native effect application (comments, labels, issue body updates)
  - provider credential/token handling
- Introduce an issue provider contract between integration services and core API:
  - normalized event envelope from provider to core
  - deterministic decision and effect intent response from core
  - optional effect outcome report back to core for observability
- Preserve existing lifecycle semantics and loop behavior while extracting transport logic.

## Consequences

- Multi-provider support becomes additive via new integration services instead of core API branching.
- Provider credentials are isolated from `smith-api`, reducing blast radius.
- Core workflow tests become easier to keep deterministic and provider-agnostic.
- Additional operational overhead appears (new service deployment, versioning, contract compatibility).
- Contract governance becomes critical; schema drift between core and providers must be managed explicitly.

## Related ADRs

- ADR-0003
- ADR-0004
- ADR-0009
- ADR-0016
