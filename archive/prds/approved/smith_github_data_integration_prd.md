# PRD: GitHub Repository and Issue Data Integration

## Summary

Replace mock data in the Documents tab with real GitHub repository and issue data fetched via the GitHub App integration. Provide a repository sidebar, paginated issue list filtered by `smith:*` labels, and an issue-to-task conversion workflow with automated planning loops.

## Background

The Documents tab initially used mock data. With the GitHub App integration in place, the tab needed to surface real repositories and issues, enabling users to browse their connected repos, see Smith-relevant issues, and convert them into autonomous development tasks.

## Deliverables

### Repository Fetching
- Frontend fetches connected repositories from `GET /v1/integrations/github-app/repositories`
- Repository sidebar in Documents tab with "not connected" graceful state
- Selecting a repository updates main view to show its open issues

### Issue Fetching API
- `GET /v1/integrations/github-app/repositories/{owner}/{repo}/issues`
- Uses GitHub App installation token for authentication
- Filters issues to only include those with `smith:*` labels
- Pagination via `page` and `per_page` query parameters
- Short-term backend cache (2 minutes) for rate limit management

### Issue Management View
- Row-based issue list with compact and detailed view toggle
- Issue detail view on click
- "Start Task" action per issue row

### Issue-to-Task Workflow
- Task initiation generates implementation plan
- Plan posted as GitHub issue comment
- Labels updated to indicate review status (`smith:review`)
- Execution gated on explicit user approval (console or `smith:ready` label)

## User Stories

### US-001: Fetch connected repositories from GitHub App integration
As a user, I want the Documents tab sidebar to display my connected GitHub repositories fetched from the backend, so that I can browse repos without leaving the Smith console.

### US-002: Implement paginated issue fetching API with label filtering
As a user, I want a backend endpoint that fetches open issues from GitHub filtered by smith:* labels with pagination support, so that only relevant issues are surfaced.

### US-003: Add backend caching for issue list responses
As a platform operator, I want short-term caching of filtered issue lists, so that the UI stays responsive without exceeding GitHub API rate limits.

### US-004: Display repository-driven issue list with view toggle
As a user, I want a row-based issue list with compact and detailed view modes, so that I can scan issues quickly or drill into details as needed.

### US-005: Implement issue-to-task conversion with plan generation
As a user, I want to start a task from an issue and have Smith generate an implementation plan posted as a GitHub comment, so that I can review the proposed approach before execution.

### US-006: Gate task execution on explicit user approval
As a user, I want task execution gated on my explicit approval via the console or a GitHub label, so that Smith does not act on issues without my review.

### US-007: Trigger automated planning loop from GitHub issue labels
As a user, I want Smith to automatically generate plans when issues are tagged with a specific label, so that the planning workflow starts without manual console interaction.

## Acceptance Criteria

From conductor spec `github_data_integration_20260327`:
- Repository list in sidebar reflects actual GitHub App installation state
- Selecting a repository fetches real, open issues from GitHub
- Only issues with `smith:*` labels are displayed
- UI supports paginating through multiple pages of issues
- Fetch errors reported via toast notifications

From `SMITH-GITHUB-APP-002` scenario:
- AC-1: Repository refresh mints installation token using configured app issuer fallback
- AC-2: Refresh succeeds when app id is unset but oauth client id is configured
- AC-3: Missing token issuer returns explicit integration error and does not clear existing catalog

## Key Files

- `cmd/smith-api/handlers_github_issues.go`
- `cmd/smith-api/handlers_github_issues_test.go`
- `frontend/src/routes/documents/+page.svelte`
- `frontend/src/routes/documents/RepositorySidebarFetch.test.ts`

## Status

Implemented. Delivered via conductor track `github_data_integration_20260327` and `issue_task_workflow_20260327`.
