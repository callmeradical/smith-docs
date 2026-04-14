# Graphify Architecture

Graphify is an AST-based knowledge graph extraction tool that produces structural graphs from repository source code. Smith integrates graphify to provide context-aware code understanding during loop execution.

## Installation in the Replica Image

Graphify is installed as a Python package (`graphifyy`) in the replica Docker image:

```dockerfile
# infra/docker/replica.Dockerfile
RUN pip install --break-system-packages graphifyy && \
    rm -rf /root/.cache/pip
```

The `graphify` binary is expected to be on the PATH inside the replica container. The `buildKnowledgeGraph` function uses `exec.LookPath("graphify")` to locate it at runtime.

## Graph Build in Loop Execution

### Pre-Work Step: `prepareLoopReferences`

During normal loop execution, `prepareLoopReferences()` calls `buildKnowledgeGraph()` as the final step after materializing all other loop reference artifacts (guardrails, context engineering docs, build instructions, etc.):

```
refs = materializeSmithfileBuildArtifacts(workspace, refs)
refs = buildKnowledgeGraph(workspace, refs)
```

The graph is built after the workspace is cloned and all reference documents are written, so it has access to the full codebase.

### Dedicated `graph_build` Loop Stage

When a loop's metadata contains `"loop_stage": "graph_build"`, the replica executes only the graph build step and exits:

```go
if cfg.Stage == "graph_build" {
    appendWorkflowStep(ctx, storeClient, loopID, correlationID, "graph", "starting knowledge graph build", nil)
    graphRefs := buildKnowledgeGraph(workspace, loopReferences{})
    // ... log metadata (graph_path, graph_size_bytes)
    return model.LoopStateSynced, "stage-graph-build-complete", nil
}
```

This allows graph builds to run as lightweight, isolated loops without triggering the full planning/implementation pipeline.

## The `buildKnowledgeGraph` Function

Source: `internal/cli/replica/main.go`

```go
func buildKnowledgeGraph(workspace string, refs loopReferences) loopReferences
```

Algorithm:

1. Check if a cached graph already exists at `.smith/loop/graph.json`. If so, set `refs.GraphPath` and return (used when a graph has been materialized from Garage storage).
2. Look up the `graphify` binary via `exec.LookPath`. If not found, log and return unchanged refs (graph is optional, not blocking).
3. Create the output directory `.smith/loop/`.
4. Run `graphify <workspace>` with a 5-minute timeout. The `GRAPHIFY_OUTPUT_DIR` environment variable is set to `.smith/loop` within the workspace.
5. Check for output at `<workspace>/graphify-out/graph.json`. If found, copy it to the canonical location at `.smith/loop/graph.json`.
6. Set `refs.GraphPath` on success.

### Fallback Behavior

Graph generation is entirely optional:

- If graphify is not installed, the function logs a message and returns unchanged refs.
- If extraction fails (timeout, parse error, etc.), the function logs the error and returns unchanged refs.
- No loop is blocked or flatlined due to graph build failure.

## Push Webhook Handler

Source: `cmd/smith-api/handlers_github_push.go`

When a GitHub push event is received, `handleGitHubPushWebhookGraphBuild` dispatches a background graph build loop:

1. Validates the push payload has a `repository.full_name` and `ref`.
2. Looks up the project associated with the pushed repository via `findProjectByRepo`.
3. Creates a loop with metadata:
   - `loop_stage: graph_build`
   - `push_ref: <ref>`
   - `push_repo: <full_name>`
   - `graph_build: true`
4. Uses an idempotency key of `graph-build:<repo>:<ref>` to prevent duplicate builds for the same push.

This ensures the knowledge graph stays fresh as code changes are pushed to the default branch.

## Graph Materialization

The graph is materialized to disk at:

```
.smith/loop/graph.json
```

This path is defined as `defaultLoopGraphPath` in the replica constants. The `loopReferences` struct carries the graph path:

```go
type loopReferences struct {
    // ... other fields ...
    GraphPath string
    // ...
}
```

## Prompt Template Integration

The graph path is injected into the build prompt template as the `GRAPH_PATH` variable:

```go
"GRAPH_PATH": graphPath,
```

This allows the agent prompt to reference the knowledge graph for structural understanding of the codebase during implementation iterations.

## Storage and Caching

When Garage (S3-compatible) storage is configured, graph blobs can be persisted and retrieved as loop artifacts. The `buildKnowledgeGraph` function checks for a pre-existing graph at the canonical path before running extraction, enabling cache hits from previously-built graphs that were materialized from storage.
