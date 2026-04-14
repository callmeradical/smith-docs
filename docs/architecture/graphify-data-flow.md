# Graphify Data Flow

Graphify is the knowledge graph extraction tool that produces a structural AST-based graph of a repository's codebase. Smith integrates graphify at two points: a background `graph_build` loop triggered by push webhooks, and a pre-work materialization step during implementation loops.

## Sequence Diagram

```mermaid
sequenceDiagram
    participant Webhook as Push Webhook
    participant API as smith-api
    participant K8s as Kubernetes
    participant Replica as smith-replica
    participant Garage as Garage S3
    participant Agent

    Note over Webhook,API: Background Graph Build
    Webhook->>API: push event (default branch)
    API->>API: findProjectByRepo()
    API->>K8s: dispatch graph_build loop
    K8s->>Replica: schedule Job
    Replica->>Replica: run graphify (5 min timeout)
    Replica->>Garage: store graph.json

    Note over Replica,Agent: Loop Pre-Work
    K8s->>Replica: schedule implementation loop
    Replica->>Garage: fetch cached graph.json
    alt cached graph found
        Replica->>Replica: write .smith/loop/graph.json
    else no cache
        Replica->>Replica: run graphify locally
    end
    Replica->>Agent: prompt includes GRAPH_PATH
```

## Push Webhook Flow

When a push event arrives at `smith-api`, the handler in `cmd/smith-api/handlers_github_push.go` dispatches a background graph build:

1. **Project resolution.** `findProjectByRepo()` iterates all projects and their `RepoBindings` to find a project whose `repo_full_name` matches the pushed repository (case-insensitive). If no project is associated, the push is ignored.

2. **Loop creation.** A loop is created with:
   - `Title`: `"graph-build: {repo_full_name}"`
   - `SourceType`: `"push_webhook"`
   - `SourceRef`: `"{repo_full_name}@{ref}"`
   - `Metadata["loop_stage"]`: `"graph_build"`
   - `Metadata["graph_build"]`: `"true"`
   - `IdempotencyKey`: `"graph-build:{repo}:{ref}"` -- ensures duplicate pushes to the same ref produce a single loop.

3. **Dispatch.** The loop enters etcd as `UNRESOLVED`. `smith-core` picks it up, acquires a lock, and schedules a `smith-replica` Kubernetes Job.

## graph_build Loop Stage

When `smith-replica` detects `cfg.Stage == "graph_build"` (in `internal/cli/replica/main.go`, line 1360), it executes a dedicated graph-only path:

1. **Workflow step.** Appends a `"graph"` workflow step: `"starting knowledge graph build"`.

2. **Graph extraction.** Calls `buildKnowledgeGraph(workspace, loopReferences{})`:
   - Checks for a cached graph at `.smith/loop/graph.json`. If present (e.g., from a prior build), uses it immediately.
   - Looks up the `graphify` binary via `exec.LookPath`.
   - Creates the output directory `.smith/loop/`.
   - Runs `graphify {workspace}` with a 5-minute timeout and `GRAPHIFY_OUTPUT_DIR` set to `.smith/loop`.
   - If graphify produces `graphify-out/graph.json`, copies it to `.smith/loop/graph.json`.

3. **Metadata recording.** The graph path and size in bytes are recorded in the journal entry.

4. **Completion.** The loop transitions to `SYNCED` with reason `"stage-graph-build-complete"`. The graph artifact is available in the workspace for subsequent loops to consume from Garage.

## Replica Pre-Work Materialization

During a standard implementation loop, `prepareLoopReferences()` calls `buildKnowledgeGraph()` as the final step of reference preparation (line 2610). The logic is:

1. **Check cache.** If `.smith/loop/graph.json` already exists (materialized from a prior `graph_build` loop's Garage artifact), the path is set on `refs.GraphPath` and no extraction runs.

2. **Local extraction.** If no cached graph exists:
   - If `graphify` is installed in the replica image, it runs locally against the cloned workspace.
   - If `graphify` is not installed, the step is silently skipped. The knowledge graph is optional and does not block loop execution.

3. **Prompt integration.** The `GRAPH_PATH` environment variable is set in the build prompt template (line 4246), pointing to `.smith/loop/graph.json`. The agent reads this file to understand codebase structure before making edits.

## Supergraph Merge Algorithm

The supergraph system (in `internal/source/smithfile/supergraph.go`) merges per-repo knowledge graphs into a project-level composite graph. This is used when a project has multiple repository bindings.

### Data Structures

```
GraphNode: { id, label, file_type, source_file, community, repo, metadata }
GraphEdge: { source, target, relation, confidence, confidence_score, cross_repo, source_file, weight }
Graph:     { nodes[], links[] }
```

### Algorithm: `BuildSupergraph(repoGraphs []RepoGraph) Graph`

**Phase 1 -- Merge with namespace prefixing:**

For each repo graph, every node ID is prefixed with the repo short name (the part after `/` in `owner/repo`). This prevents ID collisions across repos. Edges are updated to reference the prefixed IDs. Each node's `Repo` field is set to the full `owner/repo` name.

**Phase 2 -- Cross-repo edge discovery:**

`discoverCrossRepoEdges()` builds an inverted index from normalized node labels to their entries (node ID, repo, label, file type). For any label that appears in nodes from two or more different repos, pairwise edges are created:

- `Relation`: `"cross_repo_match"`
- `Confidence`: `"INFERRED"`
- `ConfidenceScore`: `0.7`
- `CrossRepo`: `true`
- `Weight`: `0.7`

A deduplication set prevents duplicate edges. The result captures API contract boundaries, shared type names, and common function signatures across repositories.

## Key Source Files

| File | Role |
|---|---|
| `cmd/smith-api/handlers_github_push.go` | Push webhook handler, project resolution, graph_build loop dispatch |
| `internal/cli/replica/main.go` | `buildKnowledgeGraph` (line 2668), `graph_build` stage handler (line 1360), prompt template integration (line 4246) |
| `internal/source/smithfile/supergraph.go` | `BuildSupergraph`, `discoverCrossRepoEdges`, `GraphNode`/`GraphEdge`/`Graph` types |
