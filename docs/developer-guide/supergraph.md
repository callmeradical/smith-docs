# Supergraph: Multi-Repo Graph Merging

The supergraph module merges per-repository knowledge graphs into a single project-level graph and discovers cross-repo connections via label matching.

Source: `internal/source/smithfile/supergraph.go`

## Types

### GraphNode

```go
type GraphNode struct {
    ID         string            `json:"id"`
    Label      string            `json:"label,omitempty"`
    FileType   string            `json:"file_type,omitempty"`
    SourceFile string            `json:"source_file,omitempty"`
    Community  int               `json:"community,omitempty"`
    Repo       string            `json:"repo,omitempty"`
    Metadata   map[string]string `json:"metadata,omitempty"`
}
```

### GraphEdge

```go
type GraphEdge struct {
    Source          string  `json:"source"`
    Target          string  `json:"target"`
    Relation        string  `json:"relation,omitempty"`
    Confidence      string  `json:"confidence,omitempty"`
    ConfidenceScore float64 `json:"confidence_score,omitempty"`
    CrossRepo       bool    `json:"cross_repo,omitempty"`
    SourceFile      string  `json:"source_file,omitempty"`
    Weight          float64 `json:"weight,omitempty"`
}
```

### Graph

```go
type Graph struct {
    Nodes []GraphNode `json:"nodes"`
    Links []GraphEdge `json:"links"`
}
```

### RepoGraph

Pairs a repository identifier (in `owner/repo` format) with its knowledge graph:

```go
type RepoGraph struct {
    RepoFullName string
    Graph        Graph
}
```

## `BuildSupergraph` Algorithm

```go
func BuildSupergraph(repoGraphs []RepoGraph) Graph
```

The algorithm runs in two phases:

### Phase 1: Merge with Prefixed IDs

For each `RepoGraph` in the input:

1. Extract the short repo name from the full name (e.g., `acme/api` becomes `api`).
2. For each node, prefix its ID with the short repo name: `api/main_server`. Set the `Repo` field to the full repository name.
3. For each edge, prefix both `Source` and `Target` with the short repo name.
4. Add all prefixed nodes and edges to the merged collections.
5. Build a `nodeIndex` map keyed by prefixed node ID for Phase 2.

This prevents ID collisions when two repos contain nodes with the same local ID.

### Phase 2: Cross-Repo Edge Discovery

The `discoverCrossRepoEdges` function finds connections between nodes in different repos by matching exported identifiers (function names, type names, endpoints):

1. Build an index of normalized (lowercased, trimmed) labels to their node entries. Each entry records the prefixed node ID, repository, label, and file type.
2. For each label that appears in entries from two or more different repos, create pairwise edges between nodes from different repos.
3. Each cross-repo edge is marked with:
   - `Relation: "cross_repo_match"`
   - `Confidence: "INFERRED"`
   - `ConfidenceScore: 0.7`
   - `CrossRepo: true`
   - `Weight: 0.7`
4. Duplicate edges are tracked via a `seen` map keyed by `sourceID->targetID`.

### Example

Given two repos:

- `acme/api` with nodes `[{ID: "types_user", Label: "User"}, {ID: "handler_create", Label: "CreateUser"}]`
- `acme/console` with nodes `[{ID: "model_user", Label: "User"}, {ID: "page_dashboard", Label: "Dashboard"}]`

The supergraph produces:

- 4 nodes: `api/types_user`, `api/handler_create`, `console/model_user`, `console/page_dashboard`
- 1 cross-repo edge: `api/types_user -> console/model_user` (matched on label "User")

No cross-repo edge is created for labels that only appear within a single repo.

## Edge Cases

- **Empty input**: Returns an empty `Graph` with nil nodes and links.
- **Same-repo label collisions**: Two nodes with the same label in the same repo do not produce cross-repo edges.
- **Single repo**: No cross-repo edges are produced.

## `ParseGraph` Utility

```go
func ParseGraph(data []byte) (Graph, error)
```

Parses a raw `graph.json` file (JSON) into a `Graph` struct. Used when loading cached graphs from disk or storage.
