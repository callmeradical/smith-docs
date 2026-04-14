# Smith API Guide

The Smith API is a REST API served by `smith-api` on the port configured by `SMITH_API_PORT` (default 8080). All endpoints under `/v1/` require authentication via Bearer token unless otherwise noted.

Source: `cmd/smith-api/bootstrap_servers.go` (route registration), `docs/developer-guide/swagger.yaml` (OpenAPI spec)

## Authentication

All API requests (except health probes, auth flows, and Swagger) require a valid session or operator token. Pass the token as a Bearer header:

```
Authorization: Bearer <token>
```

Public (unauthenticated) paths:

- `/healthz`, `/readyz`
- `/auth/*`, `/v1/auth/*`
- `/swagger/*`
- `/v1/integrations/github-app/connect/callback`

## Loop Management

### Create a Loop

```
POST /v1/loops
```

Creates a new loop (the fundamental unit of work in smith).

```bash
curl -X POST http://localhost:8080/v1/loops \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Fix login redirect bug",
    "description": "Users are redirected to 404 after login",
    "source_type": "manual",
    "source_ref": "myorg/myrepo#42",
    "idempotency_key": "fix-login-42",
    "metadata": {
      "project_id": "myproject"
    }
  }'
```

The response returns a `LoopCreateResult` with the `loop_id`, creation status, and any validation report.

Batch creation is also supported by posting an array under a `loops` key.

### List Loops

```
GET /v1/loops
```

Returns all loop states as an array of `LoopWithRevision` objects.

```bash
curl http://localhost:8080/v1/loops \
  -H "Authorization: Bearer $TOKEN"
```

### Get Loop Details

```
GET /v1/loops/{id}
```

Returns the full loop response including anomaly, environment, and state.

```bash
curl http://localhost:8080/v1/loops/loop-abc123 \
  -H "Authorization: Bearer $TOKEN"
```

### Delete a Loop

```
DELETE /v1/loops/{id}
```

```bash
curl -X DELETE http://localhost:8080/v1/loops/loop-abc123 \
  -H "Authorization: Bearer $TOKEN"
```

### Stream Loop Events

```
GET /v1/loops/stream
```

Server-sent events (SSE) stream for real-time loop state changes.

## Project Management

### Create a Project

```
POST /v1/projects
```

```bash
curl -X POST http://localhost:8080/v1/projects \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "id": "my-project",
    "name": "My Project",
    "repo_url": "https://github.com/myorg/myrepo",
    "provider_profile_id": "claude-default",
    "runtime_image": "ghcr.io/myorg/runtime:latest",
    "max_iterations": 25
  }'
```

### List Projects

```
GET /v1/projects
```

```bash
curl http://localhost:8080/v1/projects \
  -H "Authorization: Bearer $TOKEN"
```

### Get a Project

```
GET /v1/projects/{id}
```

### Update a Project

```
PUT /v1/projects/{id}
```

```bash
curl -X PUT http://localhost:8080/v1/projects/my-project \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "id": "my-project",
    "name": "My Project",
    "max_iterations": 30,
    "smithfile_overrides": {
      "runtime_image": true
    }
  }'
```

## PRD Ingestion

### Submit a PRD

```
POST /v1/ingress/prd
```

Accepts PRDs in JSON or Markdown format. The `format` field auto-detects based on whether `markdown` or `prd` (JSON) is provided.

```bash
curl -X POST http://localhost:8080/v1/ingress/prd \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "markdown": "# My PRD\n\n## Stories\n\n### Story 1\nBuild the login page",
    "source_ref": "myorg/myrepo",
    "dispatch": "tasks",
    "metadata": {
      "project_id": "my-project"
    }
  }'
```

The `dispatch` field controls how stories are dispatched: `"tasks"` creates individual task loops per story, while the default creates a single loop.

### Validate a PRD

```
POST /v1/prd/validate
```

Validates a PRD without creating loops. Returns a `PRDValidationReport` with readiness status, errors, and warnings.

### Get PRD Delivery Status

```
GET /v1/prds/{id}/delivery
```

Returns the delivery rollup for a PRD including per-story build status, loop states, and task progress.

## GitHub Webhook Integration

### Issue Webhook

```
POST /v1/webhooks/github/issues
```

Receives GitHub webhook payloads for issue events. Processes `/smith` commands in issue comments and lifecycle labels (`smith:run`, `smith:review`, `smith:plan`, etc.).

```bash
# Typically configured as a GitHub webhook URL, not called manually.
# The webhook payload is the standard GitHub issue/comment event JSON.
```

### GitHub Issue Ingress

```
POST /v1/ingress/github/issues
```

Direct ingress endpoint for GitHub issues (used by CLI and automation).

## Document Management

### List Documents

```
GET /v1/documents
```

### Get Document

```
GET /v1/documents/{id}
```

### Document Delivery Status

```
GET /v1/documents/{id}/delivery
```

Returns delivery and build status for a document across submissions and stories.

```bash
curl http://localhost:8080/v1/documents/doc-abc/delivery \
  -H "Authorization: Bearer $TOKEN"
```

### Stream Documents

```
GET /v1/documents/stream
```

SSE stream for real-time document changes.

## Additional Endpoints

### Environment Presets

- `GET /v1/environment/presets` -- List available presets
- `GET /v1/environment/presets/{name}` -- Get preset by name

### Providers

- `GET /v1/providers/catalog` -- List available provider types
- `GET /v1/providers` / `POST /v1/providers` -- List or create provider profiles
- `GET /v1/providers/{id}` / `PUT /v1/providers/{id}` -- Get or update a provider

### Tasks

- `GET /v1/tasks` / `POST /v1/tasks` -- List or create tasks
- `GET /v1/tasks/{id}` -- Get task by ID

### Control and Observability

- `POST /v1/control/override` -- Runtime override control
- `GET /v1/audit` -- Query audit log
- `GET /v1/audit/stream` -- SSE audit event stream

### Health

- `GET /healthz` -- Liveness probe (unauthenticated)
- `GET /readyz` -- Readiness probe (unauthenticated)

## Loop States

Loops transition through the following states:

| State | Description |
|---|---|
| `unresolved` | Created, waiting for a worker |
| `running` | Actively being executed by a replica |
| `synced` | Completed successfully |
| `flatline` | Failed after exhausting retries |
| `cancelled` | Cancelled by operator or automation |
