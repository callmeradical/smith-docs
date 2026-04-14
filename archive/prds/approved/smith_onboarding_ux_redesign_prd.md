# PRD: Onboarding UX Redesign with Guided Sequential Steps

## Summary

Replace Smith's parallel three-card onboarding layout with a guided, sequential stepper-based activation experience. The redesign maintains all existing GitHub OAuth, GitHub App installation, and repository attachment APIs while providing explicit step sequencing, visual lock-state clarity, and post-activation guidance.

## Background

The original onboarding presented three parallel cards (Auth, Install, Select Repo) simultaneously, creating confusion about ordering and prerequisites. Users attempted to install the GitHub App before signing in, or select repos before installing — both of which failed silently.

## Deliverables

### Sequential Step Timeline
- Three-step progression: GitHub Auth -> Install GitHub App -> Select Repository
- Visual state indicators: active, locked, complete, required
- Lock states show prerequisite copy explaining what must be completed first

### Active-Step Action Panel
- Only the current active step exposes its primary CTA
- Non-active steps become read-only summaries
- Single dominant CTA per step (GitHub-branded sign-in, install, select)

### Repository Picker Modernization
- Inline feedback states: loading, empty catalog, no search matches, already-attached, refresh errors
- Compact attached-repo confirmation list
- Refresh CTA with error recovery

### Post-Activation Guidance
- "What happens next" section after all steps complete
- Readiness-gated success state — "Open Pods" CTA only when `readiness.ready` is true
- Pending readiness guidance for incomplete setup

### Responsive and Accessible
- Desktop, tablet, and mobile layouts
- Keyboard navigation and focus management
- Playwright E2E coverage for all viewport sizes

## User Stories

### US-001: Audit onboarding UX gaps and codify visual delta
As a developer, I want a documented audit of the current onboarding UX structure, state gating, and visual delta checklist, so that implementation stories have a concrete baseline to work from.

### US-002: Implement activation-page layout shell
As a user, I want the onboarding page to use a centered activation hero layout with a single primary activation frame, so that the setup experience feels focused and intentional.

### US-003: Add sequential stepper with lock and completion states
As a user, I want a step timeline with lock states and prerequisite copy, so that I understand the required order and cannot attempt steps before completing prerequisites.

### US-004: Redesign active-step action panel and CTA hierarchy
As a user, I want only the current active step to expose its primary CTA with GitHub-branded styling, so that I always know which action to take next without competing buttons.

### US-005: Modernize repository selection panel within guided flow
As a user, I want inline feedback states for loading, empty catalog, no matches, and errors in the repository picker, so that I can troubleshoot selection issues without confusion.

### US-006: Add post-activation guidance and success transition
As a user, I want a readiness-gated success state with post-activation guidance, so that I only proceed to the main app when setup is fully complete.

### US-007: Harden responsiveness, accessibility, and regression coverage
As a user, I want the onboarding flow to work across desktop, tablet, and mobile with keyboard navigation support, so that the experience is accessible on any device.

## Acceptance Criteria

From `SMITH-GITHUB-APP-003`:
- AC-1: Attach action updates attached repository list and readiness status without full page reload
- AC-2: Attaching selected repository moves it from attachable to attached list immediately
- AC-3: Attach failure shows actionable error and keeps current selection intact

Additional:
- Step lock states are derived deterministically from auth/installation/readiness API state
- No API contract changes — all existing endpoints and payload shapes preserved
- Unit tests cover step state derivation and lock semantics

## Key Files

- `frontend/src/routes/onboarding/+page.svelte`
- `frontend/src/routes/onboarding/onboarding-page.test.ts`
- `frontend/e2e/github-app-flow.spec.js`
- `docs/onboarding-activation-visual-delta-audit.md`

## Status

Implemented. Delivered by ralph run `20260326-130214-18044` (7 iterations).
