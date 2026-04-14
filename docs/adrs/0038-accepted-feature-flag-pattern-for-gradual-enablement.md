# ADR-0033: Feature Flag Pattern for Gradual Feature Enablement

## Status
Accepted

## Context
New features (tasks, integrations, secrets, provider types, capabilities) needed safe rollout controls without requiring code deployment. Features should be independently toggleable per environment to support staged rollouts and operator customization.

## Decision
Implement runtime feature flags via environment variables:

- **Frontend**: Helm ConfigMap injects flags into `runtime-config.js`, which the SvelteKit app reads at startup.
- **Backend**: Server config reads flags from environment variables set through Helm values.
- **Per-flag PRDs**: Each flag has a dedicated PRD documenting its rollout criteria and acceptance conditions.
- All flags default to disabled.

## Consequences
Ten feature flags implemented and wired:

- `tasks`, `tasksKanban`, `featureCapability`, `integrations`, `secrets`
- `providerClaude`, `providerGemini`, `prdDiagnosticResolve`, `capabilityAccess`, `showComingSoonProviders`

Operators control feature availability through Helm values without rebuilding or redeploying application images. Each flag can be toggled independently per environment (local, staging, production).
