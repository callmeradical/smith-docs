# Frontend Design Language Audit

Last updated: 2026-03-27

## Scope

This audit captures the current frontend design language in the Svelte console and identifies where implementation is cohesive versus fragmented.

Reviewed evidence:
- global tokens and shared styles: `frontend/src/app.css`
- shell/navigation primitives: `frontend/src/lib/components/Sidebar.svelte`, `frontend/src/lib/components/TopBar.svelte`, `frontend/src/lib/navigation.ts`
- route-level compositions: `frontend/src/routes/onboarding/+page.svelte`, `frontend/src/routes/settings/+page.svelte`, `frontend/src/routes/pods/+page.svelte`, `frontend/src/routes/documents/+page.svelte`, `frontend/src/routes/tasks/kanban/+page.svelte`

## Current design language

### 1) Color and mood

- Primary accent is Smith green (`#86BC25`) via `--color-primary-500` and `--accent` in `frontend/src/app.css`.
- Base visual direction is dark, high-contrast, and operational (`--bg: #000000`, dark shell/sidebar gradients).
- There is a light mode token set (`:root.light`) with mirrored surface depth tokens.
- Onboarding has its own atmospheric token layer (`--onboarding-*`) with gradients, textured overlays, and stateful timeline colors.

### 2) Typography

- Core sans stack is Open Sans + system fallback (`--sans`), with JetBrains Mono for operational/readout fields (`--mono`).
- UI usage patterns emphasize:
  - uppercase, tracking-heavy micro labels for section chrome
  - monospaced values for IDs, handles, and machine-oriented metadata
  - bold utility headings for card-level hierarchy

### 3) Shape and spatial grammar

- Global radius language is intentionally sharp/minimal (`--radius: 0px`) and many components use `rounded-none`.
- Surfaces use a depth ladder (`--surface-1/2/3`, `--elevation-*`) with subtle border and inner-highlight layering.
- Shell and settings emphasize bordered panels over soft cards.

### 4) Interaction and state language

- Primary CTA style is green background + bold uppercase treatment.
- Status semantics are color-coded but generally consistent (green connected/ok, gray neutral/idle, red failure states).
- Onboarding state modeling includes complete/locked/active visual language with timeline affordances.

## Strengths

- Tokenized global foundation exists (color, typography, shell, surface depth, onboarding overlay system).
- Distinct product identity is visible (green accent, operational dark shell, monospaced telemetry cues).
- Onboarding and profile/settings improvements indicate a deliberate move from generic utility styling to branded structure.

## Gaps / drift

1. Hardcoded style density is still high in route files (especially `settings`), creating token bypass and inconsistency risk.
2. Design language is not yet documented as an explicit internal contract (no canonical style guideline page for contributors).
3. Component-level primitives are partially standardized (surfaces), but CTA, field, badge, and nav item variants are duplicated.
4. Dark-mode-first assumptions remain strong; light-mode parity exists in tokens but appears less systematically applied.

## Recommended next steps

1. Define an internal design language contract (tokens, component variants, interaction states).
2. Extract repeated UI patterns into shared primitives (`Button`, `Badge`, `Field`, `SectionCard`, `NavItem`).
3. Reduce hardcoded color/class literals in route files by routing through tokenized utility classes.
4. Add visual regression coverage for critical routes (`onboarding`, `settings/profile`, `tasks/kanban`, `documents`).

## Planning linkage

This audit is represented in the feature PRD pack as:
- `.agents/tasks/feature-prds/18-frontend-design-language-system.json`
