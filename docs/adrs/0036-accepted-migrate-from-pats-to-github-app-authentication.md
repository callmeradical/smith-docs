# ADR-0031: Migrate from PATs to GitHub App Authentication

## Status
Accepted

## Context
Personal Access Tokens (PATs) were static, broadly scoped, and required manual rotation. This security posture was weak for multi-repo environments and placed operational burden on operators to manage token lifecycle.

## Decision
Adopt the GitHub App authentication model:

- **Operator sign-in** uses OAuth with GitHub App credentials.
- **Repo operations** (PR creation, issue management) use short-lived installation tokens (~1 hour), minted on demand.
- **Multi-installation support** allows a single smith instance to operate across multiple GitHub organizations.
- PAT credential UI and related APIs have been removed.

## Consequences
- GitHub App installation store and OAuth callback persistence added to the backend.
- Repository catalog APIs introduced for installation-scoped repo discovery.
- Installation tokens are minted on demand, eliminating static credential storage for repo operations.
- Frontend onboarding flow redesigned around the App connect experience.
