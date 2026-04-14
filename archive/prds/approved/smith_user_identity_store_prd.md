# PRD: User Identity Store and Session Management

## Summary

Implement persistent user identity storage and session management backed by GitHub OAuth authentication. Users authenticate once and maintain active sessions across server restarts, update profile preferences, and manage sessions through a dedicated settings section.

## Background

Prior to this feature, Smith had no persistent user model — OAuth tokens were stored in ephemeral session cookies with no server-side record. Server restarts invalidated all sessions, and there was no way to associate audit events with a specific user identity.

## Deliverables

### Persistent User and Session Stores
- `FileUserStore` and `FileAuthSessionStore` with CRUD operations
- K8s Secret-backed implementations for production (`k8s/user_store.go`, `k8s/auth_session_store.go`)
- Expiry-aware session management with automatic cleanup
- GitHub identity lookups (find user by GitHub user ID)

### OAuth Callback Persistence
- Upsert user record on OAuth callback by GitHub identity
- Create linked auth session with configurable TTL
- Security-first error handling — no identity leakage on failure

### API Endpoints
- `GET /v1/auth/session` — verify authentication and retrieve session user payload
- `GET /v1/users/me` — retrieve current authenticated user profile
- `PATCH /v1/users/me` — update profile preferences (display_name, timezone, theme_preference)
- `GET /v1/auth/sessions` — list active sessions with expiry times
- `DELETE /v1/auth/sessions/{sessionID}` — revoke individual sessions

### Settings Profile UI
- Profile header with avatar, display name, GitHub login
- Editable preferences form with save feedback
- Connected GitHub account card
- Unauthorized redirect to onboarding

### Audit Attribution
- Sign-in and sign-out flows append user-linked audit records
- All API operations carry authenticated user metadata

## User Stories

### US-001: Define persistent user and auth-session stores
As a platform operator, I want file-backed and ConfigMap-backed user and session stores with CRUD operations, so that user identity survives server restarts.

### US-002: Wire API server with user/session persistence
As a platform operator, I want the API server bootstrap to initialize and inject persistent identity stores, so that session resolution uses durable storage with in-memory fallback.

### US-003: Persist user on OAuth callback and create linked session
As a user, I want my identity to be upserted and a durable session created on OAuth callback, so that I remain authenticated across server restarts.

### US-004: Upgrade session and current-user APIs
As a frontend client, I want GET /v1/auth/session and GET /v1/users/me to return canonical user profile data from persisted identity, so that the UI can display authenticated user details.

### US-005: Add profile update endpoint and validation
As a user, I want to update my display name, timezone, and theme preference via PATCH /v1/users/me with field-level validation, so that my profile reflects my preferences.

### US-006: Implement settings profile section with target visual composition
As a user, I want a settings profile page with avatar, editable preferences form, and connected GitHub account card, so that I can manage my identity from the console.

### US-007: Connect profile UI to session and user endpoints
As a user, I want the settings profile to load from canonical user endpoints and redirect to onboarding when unauthenticated, so that profile data is always current and access is gated.

### US-008: Audit attribution and identity regression coverage
As a platform operator, I want sign-in and sign-out flows to emit user-linked audit records, so that all authentication events are attributable to specific user identities.

## Acceptance Criteria

From `SMITH-GITHUB-AUTH-001` (session persistence):
- AC-1: Session lookup resolves persisted session and associated user records before fallback
- AC-2: Valid session cookie remains authenticated after API restart
- AC-3: Expired session returns unauthenticated and does not return stale user payload

From `SMITH-GITHUB-AUTH-002` (profile update):
- AC-1: Profile patch accepts display name, timezone, and theme preference with validation
- AC-2: Valid timezone update persists and is returned on subsequent read
- AC-3: Patch including GitHub identity fields returns validation error and persists nothing

From `SMITH-GITHUB-AUTH-003` (auth audit):
- AC-1: Sign-in and sign-out flows append user-linked audit records with identity metadata
- AC-2: Sign-out emits audit event with user id and github login
- AC-3: Unauthorized session delete attempt does not emit successful sign-out audit event

## Key Files

- `internal/source/provider/user_store.go`
- `internal/source/provider/auth_session_store.go`
- `internal/source/provider/k8s/user_store.go`
- `internal/source/provider/k8s/auth_session_store.go`
- `cmd/smith-api/handlers_auth_github_oauth.go`
- `cmd/smith-api/handlers_auth_sessions.go`
- `frontend/src/routes/settings/+page.svelte` (profile section)
- `frontend/src/routes/settings/settings-page.test.ts`

## Status

Implemented. Delivered by ralph run `20260326-140346-84904` (8 iterations).
