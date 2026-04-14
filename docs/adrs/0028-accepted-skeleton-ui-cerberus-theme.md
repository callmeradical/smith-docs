# ADR-0028: Adopt Skeleton UI with Cerberus Theme

- Status: Accepted
- Date: 2026-03-31

## Context

The console frontend used Flowbite components with hardcoded color values. This created inconsistency across components, made dark mode unreliable, and required per-component color overrides. A design system was needed for consistent theming.

## Decision

Migrate the console to Skeleton UI with a custom Cerberus theme. Remove all Flowbite dependencies. Replace hardcoded colors with CSS custom properties from the theme.

- `cerberus-theme.css` defines the full color palette as CSS variables.
- All components reference theme variables instead of hex/rgb values.
- Skeleton UI provides accessible, themeable component primitives.
- Design direction follows HashiCorp Helios as a reference (per project feedback).

## Consequences

- Consistent visual language across all console surfaces.
- Dark mode works automatically through theme variable switching.
- All Flowbite imports and dependencies removed.
- New components inherit theme defaults without manual color matching.

**Note:** This decision was made while the console lived in the smith monorepo. The implementation now lives in `callmeradical/smith-console`.
