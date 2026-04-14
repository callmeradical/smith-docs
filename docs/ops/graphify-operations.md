# Graphify Operations Guide

This guide covers operational concerns for the graphify knowledge graph integration in smith.

## Graph Build Jobs

Graph builds run in two contexts:

### As a Pre-Work Step in Normal Loops

During every loop execution, `prepareLoopReferences()` calls `buildKnowledgeGraph()` after cloning the workspace and setting up reference documents. The graph is built inline before the planning and implementation stages begin.

- Timeout: 5 minutes.
- The graph is optional -- if graphify is not installed or extraction fails, the loop continues without a graph.
- Output is written to `.smith/loop/graph.json` inside the workspace.

### As a Dedicated `graph_build` Loop Stage

When triggered by a push webhook, a dedicated loop is created with `loop_stage: graph_build`. This loop:

1. Clones the repository.
2. Runs `buildKnowledgeGraph()`.
3. Logs the graph path and size in bytes to the journal.
4. Transitions to `synced` with reason `stage-graph-build-complete`.

These loops are lightweight and complete quickly since they skip planning and implementation entirely.

## Push Webhook Triggers

The push webhook handler at `POST /v1/webhooks/github/issues` (routed internally) dispatches a `graph_build` loop whenever a push event is received for a repository that is bound to a project.

Key behavior:

- Only processes pushes to branches with a valid `ref`.
- Looks up the project by matching the pushed repository's `full_name` against project repo bindings.
- Uses the idempotency key `graph-build:<repo>:<ref>` to prevent duplicate builds for the same push.
- Logs `graph build dispatched` at info level on success, or `graph build dispatch failed` at warn level on failure.

To verify push webhook integration is working, check API logs for:

```
graph build dispatched repo=<repo> ref=<ref> loop_id=<id> project_id=<pid>
```

## Monitoring Graph Freshness

Track graph freshness through:

1. **Loop journal entries**: Graph build loops log `stage-graph-build-complete` with metadata including `graph_size_bytes`. Monitor for:
   - Loops with stage `graph_build` that transition to `synced` -- indicates successful builds.
   - Loops with stage `graph_build` that transition to `flatline` -- indicates build failures.

2. **Graph file metadata**: Each successful build records `graph_path` and `graph_size_bytes` in the journal entry metadata. A zero-byte graph or missing graph path indicates extraction produced no output.

3. **Push webhook response**: The push handler returns a JSON response with `status: "accepted"` and the `loop_id` for tracking.

## Garage Storage for Graph Blobs

When Garage (S3-compatible) storage is configured for artifacts, graph files can be persisted alongside other loop artifacts. The `buildKnowledgeGraph` function checks for a pre-existing graph at `.smith/loop/graph.json` before running extraction. If a graph was previously stored and then materialized from Garage, the extraction step is skipped.

Relevant environment variables for artifact storage:

| Variable | Purpose |
|---|---|
| `SMITH_ARTIFACTS_GARAGE_ENDPOINT` | Garage S3-compatible endpoint URL |
| `SMITH_ARTIFACTS_GARAGE_REGION` | Region for S3 client |
| `SMITH_ARTIFACTS_GARAGE_BUCKET` | Bucket for loop artifacts (including graphs) |
| `SMITH_ARTIFACTS_GARAGE_ACCESS_KEY_ID` | Access key for Garage |
| `SMITH_ARTIFACTS_GARAGE_SECRET_ACCESS_KEY` | Secret key for Garage |
| `SMITH_ARTIFACTS_STORAGE_BACKEND` | Storage backend selection (`auto`, `local`, `s3`) |

## Cache Management

The graph build uses a simple file-existence cache:

1. If `.smith/loop/graph.json` exists when `buildKnowledgeGraph` runs, the cached version is used and extraction is skipped.
2. When running a fresh graph build, graphify outputs to `<workspace>/graphify-out/graph.json`, which is then copied to the canonical `.smith/loop/graph.json` location.

To force a graph rebuild (invalidate cache), ensure no pre-existing `graph.json` exists at the canonical path before the build runs. In practice, dedicated `graph_build` loops start with a fresh workspace clone, so they always run a fresh extraction.

## Troubleshooting

### Graphify Not Installed

Log message: `graphify: not installed, skipping knowledge graph build`

The `graphifyy` package must be installed in the replica image. Verify the replica Dockerfile includes:

```dockerfile
RUN pip install --break-system-packages graphifyy
```

### Extraction Timeout

The graphify command runs with a 5-minute timeout. For very large repositories, extraction may exceed this limit. The log will show:

```
graphify: extraction failed: <error>
<combined output>
```

Consider splitting large monorepos into smaller graph-build scopes or increasing the timeout if needed (requires a code change to the `buildKnowledgeGraph` function).

### No Output Produced

If graphify runs successfully but produces no `graphify-out/graph.json`, the graph will not be materialized. Check that the repository contains parseable source files that graphify supports. The `GRAPHIFY_OUTPUT_DIR` environment variable is set to `.smith/loop` during execution.

### Push Webhook Not Triggering Builds

Verify:

1. The repository is bound to a project (check project repo bindings).
2. The push webhook is configured to deliver to `POST /v1/webhooks/github/issues`.
3. The push includes a valid `ref` field.
4. The project store is available (check for `project store unavailable` in the response).
