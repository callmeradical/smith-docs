# ADR 0041: Remove smith-chat Service Boundary

- Status: Accepted
- Date: 2026-04-08
- Supersedes: ADR-0007

## Context

ADR-0007 proposed splitting chat workloads into a dedicated `smith-chat` service, reasoning that chat sessions have different scaling and failure profiles from control plane APIs. The service was never implemented — `cmd/smith-chat/` was never created, no Helm deployment exists, and no routes were extracted from `smith-api`.

Chat functionality is currently gated behind the `SMITH_FEATURE_CHAT_ENABLED` feature flag and handled within `smith-api`. Stale references to `smith-chat` persist in GUARDRAILS.md (SIGN #7), mise.toml, architecture docs, and operational runbooks.

A graphify knowledge graph audit (2026-04-08) identified `smith-chat` as an isolated doc node with zero code connections — a documentation accuracy risk.

## Decision

Remove `smith-chat` as an architectural concept. Chat workloads remain in `smith-api`, gated by `SMITH_FEATURE_CHAT_ENABLED`.

- Remove GUARDRAILS SIGN #7 (dedicated smith-chat boundary).
- Remove all `smith-chat` references from docs, mise.toml, and architecture diagrams.
- Mark ADR-0007 as superseded.
- If chat scaling becomes a concern in the future, revisit as a new ADR with implementation evidence.

## Consequences

- One fewer phantom service in architecture docs reduces confusion for contributors.
- GUARDRAILS shrinks from 33 to 32 signs, all of which now reflect actual code.
- Chat feature development continues in `smith-api` behind the feature flag without an artificial service boundary constraint.
- If chat traffic eventually demands separation, a new ADR should be written with concrete load data.

## Related ADRs

- ADR-0007 (superseded)
- ADR-0038 (Feature Flag Pattern — `SMITH_FEATURE_CHAT_ENABLED` remains active)
