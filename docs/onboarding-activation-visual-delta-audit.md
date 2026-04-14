# US-001 Onboarding UX Gap Audit: Baseline to Visual Delta

## Scope and source files
- `frontend/src/routes/onboarding/+page.svelte`
- `frontend/src/app.css`
- `frontend/src/routes/onboarding/onboarding-page.test.ts` (contract behavior cross-check)

## Current onboarding baseline

### Structure and interaction model (`+page.svelte`)
- On mount, onboarding loads session, readiness, installation status, and repositories in sequence with prerequisite gating (`onMount` + `refreshAll`) and updates shared onboarding state in `appState` (`onboardingReady`, `onboardingChecked`, `onboardingState`).
- API behavior currently used by the UI:
  - `GET /v1/auth/session`
  - `DELETE /v1/auth/session`
  - `GET /v1/onboarding/readiness`
  - `GET /v1/integrations/github-app/status`
  - `GET /v1/integrations/github-app/repositories`
  - `POST /v1/integrations/github-app/repositories/refresh`
  - `POST /v1/integrations/github-app/repositories/attach`
- CTA link destinations currently used in markup:
  - `/api/v1/auth/github/start`
  - `/api/v1/integrations/github-app/connect/start`
  - `goto('/pods')` on readiness success
- The page renders a top bar and a single content container with a three-card grid (`xl:grid-cols-3`) for:
  1. GitHub sign-in
  2. Installation connect
  3. Repository attach
- The readiness panel is visually separated below the grid and only shown when authenticated.
- Locking is currently implicit by:
  - hiding repository inputs behind prerequisite branches
  - disabling install/connect and attach controls
  - showing `required`/`connected` badges
- Example gap (required by story): the current flow uses three independent cards and does not provide one guided timeline/stepper container.

### Style and token constraints (`app.css`)
- Global design system is dark-first with light overrides; key palette anchor is `--color-primary-500: #86BC25`.
- Root radius token is hard-edged (`--radius: 0px`), matching current onboarding usage of `rounded-none`.
- Surface/border/elevation tokens exist and are reusable (`--surface-*`, `--border-*`, `--elevation-*`) but onboarding currently leans on utility classes (`bg-black`, `border-gray-*`) instead of `surface-*` classes.
- Typography defaults are `--sans: Open Sans` and `--mono: JetBrains Mono`; current onboarding heavily uses uppercase, tight tiny labels (`text-[10px]`, `tracking-widest`, uppercase badges/buttons).
- Light mode utility remaps (`.light .bg-black`, `.light .text-gray-*`, `.light .border-gray-*`) constrain how onboarding utility classes resolve across themes.
- Flowbite cyan classes are forced to Smith green globally, so CTA variants that depend on cyan map to `#86BC25`.
- Existing shared component classes:
  - `.smith-filter-control` (uppercase dense control style, zero radius)
  - `.smith-btn*` (rounded 8px; not currently used by onboarding cards/buttons)
  - `.smith-chip[data-state=pass|warn|fail]` (state tokenization pattern available for step states)

## Visual delta checklist (baseline -> target)

- [ ] Layout: Replace `xl:grid-cols-3` independent cards with one guided activation container that includes a step timeline and active-step panel.
- [ ] Layout: Keep current responsive safety (single-column behavior at small widths) while changing desktop composition.
- [ ] Hierarchy: Promote a focused hero/title/subtitle block above the guided container; demote utility-heavy headings.
- [ ] Hierarchy: Move readiness messaging into the guided progression context instead of a detached post-grid card.
- [ ] Typography: Reduce all-caps saturation in body copy and secondary labels; preserve uppercase only for compact metadata chips where useful.
- [ ] Typography: Increase readable body scale for explanatory text (currently dominated by `text-xs` and `text-[10px]` patterns).
- [ ] Color: Replace flat black card treatment with layered onboarding-specific surfaces using existing surface/elevation tokens and maintain `#86BC25` as primary action accent.
- [ ] Color: Ensure light-mode appearance is intentional under existing `.light` utility overrides and does not depend on dark-only contrast assumptions.
- [ ] Lock states: Shift from implicit lock behavior (hidden controls/disabled buttons) to explicit step states (`active`, `locked`, `complete`) with reason text.
- [ ] Lock states: Keep prerequisite semantics unchanged: repository selection remains unavailable until authentication and installation connection are satisfied.
- [ ] CTA behavior: Enforce one dominant primary CTA for the active step; convert non-active-step actions to secondary or contextual actions.
- [ ] CTA behavior: Preserve existing action endpoints and verbs (sign in, connect/reconnect, refresh status/catalog, attach repository, open pods) while restyling hierarchy.

## Contract guardrails (negative case protection)

Do not introduce visual/spec requirements that change onboarding API contracts or behavioral semantics. Specifically:
- Keep current endpoint contract usage and payload shape assumptions (e.g., `full_name` for repository attach).
- Keep current readiness gating semantics and app state fields (`onboardingReady`, `onboardingChecked`, `onboardingState`).
- Keep authentication/install/repository progression order intact.
- Keep existing test-observed CTA routes (`/api/v1/auth/github/start`, `/api/v1/integrations/github-app/connect/start`) and readiness success destination (`/pods`) unless a later story explicitly scopes route changes.
