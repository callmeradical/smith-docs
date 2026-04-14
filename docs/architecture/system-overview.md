# System Architecture Overview

Smith is a distributed autonomous orchestration platform composed of several microservices coordinating via **etcd**, **Kubernetes**, **PostgreSQL**, and **Garage (S3)**.

## Deployment Topology

```mermaid
C4Component
    title Smith Deployment Topology

    Container_Boundary(api_boundary, "API Layer") {
        Component(smith_api, "smith-api", "Go binary", "HTTP API, webhooks, project store")
    }

    Container_Boundary(control_boundary, "Control Plane") {
        Component(smith_core, "smith-core", "Go binary", "Loop orchestrator, K8s Job dispatch")
        Component(smith_daemon, "smith-daemon", "Go binary", "Retention cleanup, policy reload")
    }

    Container_Boundary(worker_boundary, "Worker Pods") {
        Component(smith_replica, "smith-replica", "Go binary", "Ephemeral worker, graphify, agent runtime")
    }

    Container_Boundary(data_boundary, "Data Substrate") {
        ComponentDb(etcd, "etcd v3", "KV store", "State machine, locks, journal")
        ComponentDb(postgres, "PostgreSQL", "RDBMS", "Document metadata, projects")
        ComponentDb(garage, "Garage S3", "Object store", "Blobs, graphs, bundles")
    }

    Container_Boundary(external_boundary, "External") {
        Component(github, "GitHub", "SaaS", "Webhooks, App auth, issues, code push")
    }

    Rel(smith_api, etcd, "state, journal, anomalies")
    Rel(smith_api, postgres, "documents, projects")
    Rel(smith_api, garage, "document blobs")
    Rel(smith_api, github, "webhooks, tokens, issues")
    Rel(smith_core, etcd, "watch loops, acquire locks")
    Rel(smith_core, smith_replica, "schedule K8s Jobs")
    Rel(smith_daemon, etcd, "prune old records")
    Rel(smith_replica, etcd, "read anomaly, write state")
    Rel(smith_replica, garage, "cached graphs, bundles")
    Rel(smith_replica, github, "clone, push, PR")
```

## Core Components

- **`smith-api`**: The primary gateway for the Console and CLI. Handles authentication, project/provider management, and ingress (GitHub/PRD).
- **`smith-core`**: The loop orchestrator. Watches etcd for unresolved loops, manages per-loop locks, and schedules **`smith-replica`** Jobs in Kubernetes.
- **`smith-daemon`**: A background controller for retention and cleanup. Reconciles loop age against policies and prunes old etcd/storage records.
- **`smith-replica`**: The ephemeral worker Job (invoked via `smith replica run` from `internal/cli/replica/`). Clones code, plans changes, executes implementation iterations, and validates outcomes before committing.

## Data Substrate

- **etcd (v3)**: The authoritative state machine. Stores loop states, journals, locks, and task contracts.
- **PostgreSQL**: Stores metadata for `Document` records (PRDs, tech specs) and operator settings (projects, provider profiles).
- **Garage (S3)**: Stores content blobs for `Document` records, ensuring high-performance access to large requirement sets.

## Primary Execution Flow

The following diagram illustrates the standard "PRD-to-Commit" flow in the Smith platform.

```mermaid
sequenceDiagram
    participant Op as Operator (Console/CLI)
    participant API as smith-api
    participant Core as smith-core
    participant Rep as smith-replica (Job)
    participant Git as GitHub/VCS

    Op->>API: Submit PRD
    API->>API: Generate Task Contracts
    Op->>API: Approve Task & Create Loop
    
    Note over API,Core: etcd state: UNRESOLVED
    
    Core->>Core: Acquire Loop Lock
    Core->>API: Transition to RUNNING
    Core->>Rep: Schedule Replica Job
    
    Rep->>Git: Clone Repository
    Rep->>Rep: Plan Implementation
    loop Implementation Iterations
        Rep->>Rep: Edit Code
        Rep->>Rep: Validate (Tests/Lint)
    end
    Rep->>Git: Push Changes (Completion Protocol)
    Rep->>API: Finalize State (SYNCED)
    
    Note over API,Core: etcd state: SYNCED
    
    API-->>Op: Notify Completion
```

## Smithfile (Repo-Owned Project Config)

The **Smithfile** is a YAML file committed to the root of a target repository that defines how smith configures loops for that repo. It controls runtime images, LLM provider selection, lifecycle scripts, environment variables, build instructions, guardrails, and disposition profiles.

**Attachment flow:** When a repository is attached via the GitHub App (`POST /v1/integrations/github-app/repositories/attach`), smith-api fetches the Smithfile from the repo's default branch. If present and valid, a `Project` is created (or updated) with a deterministic ID derived from the repo name (`proj-<hash>`). The Smithfile fields are merged into the project using `smithfile.Merge()`, which respects server-side overrides stored in `SmithfileOverrides`.

**Dispatch-time refresh:** Each time a loop is created, the Smithfile is re-read from the active repository and merged into the in-memory project, ensuring the loop picks up any config changes without requiring re-attachment.

If no Smithfile is found during attachment, smith opens a GitHub issue on the repository with setup instructions and rejects the attachment with `422 smithfile_required`.

See [Smithfile Data Flow](smithfile-data-flow.md) for the full sequence diagram and ERD.

## Knowledge Graph (graphify pre-work)

Smith integrates **graphify** to produce structural AST-based knowledge graphs of a repository's codebase. The knowledge graph gives the agent a map of the codebase's types, functions, packages, and their relationships before it begins coding.

**Push-triggered graph build:** When a push webhook arrives for a project's default branch, smith-api dispatches a background `graph_build` loop. The replica runs `graphify` against the cloned workspace and stores the resulting `graph.json` at `.smith/loop/graph.json`. An idempotency key (`graph-build:{repo}:{ref}`) prevents duplicate builds for the same push.

**Pre-work materialization:** During standard implementation loops, `prepareLoopReferences()` calls `buildKnowledgeGraph()` as its final step. If a cached graph exists (from a prior `graph_build` loop), it is used directly. Otherwise, graphify runs locally if installed. The graph is optional -- if graphify is not available, the loop proceeds without it.

**Supergraph merge:** For multi-repo projects, `BuildSupergraph()` merges per-repo graphs by prefixing node IDs with the repo short name and discovering cross-repo edges via label matching (e.g., shared function names, type names, API endpoints).

The graph path is injected into the agent's build prompt via the `GRAPH_PATH` template variable.

See [Graphify Data Flow](graphify-data-flow.md) for the full sequence diagram.

## Guardrails Enforcement (Loop Blocking)

Guardrails define the safety constraints that autonomous agents must follow during implementation loops. Smith enforces a hard gate: **loops without guardrails are blocked with a `flatline` state**.

Guardrails are checked from two sources, in order:

1. **Smithfile `guardrails` field** -- if non-empty, the content is materialized to `.smith/loop/project-guardrails.md` by `materializeSmithfileBuildArtifacts()`.
2. **`GUARDRAILS.md` at the repo root** -- if the file exists and is non-empty in the cloned workspace.

If neither source provides guardrails, `guardrailsPresent()` returns false and the replica transitions the loop to `LoopStateFlatline` with reason `"guardrails-missing"`. A journal entry is recorded explaining the block.

**At attachment time**, the same two-source check runs. If guardrails are absent, a GitHub issue is opened on the repository warning that loops will be blocked until guardrails are added.

When guardrails are present, they are included in the agent's build prompt via `PROJECT_GUARDRAILS_PATH`, `GUARDRAILS_PATH`, and `GUARDRAILS_REF_PATH` template variables. The agent reads these files before making any code edits.

```mermaid
flowchart TD
    Start([Loop enters implementation stage])
    CheckSmithfile{Smithfile guardrails<br/>non-empty?}
    Materialize[Materialize to<br/>.smith/loop/project-guardrails.md]
    CheckFile{GUARDRAILS.md exists<br/>at repo root?}
    Present([Guardrails present])
    Block([Block loop<br/>flatline: guardrails-missing])
    Deliver[Agent receives constraints<br/>before coding]

    Start --> CheckSmithfile
    CheckSmithfile -->|non-empty| Materialize
    Materialize --> Present
    CheckSmithfile -->|empty| CheckFile
    CheckFile -->|exists| Present
    CheckFile -->|not found| Block
    Present --> Deliver
```

## Internal Architecture Docs

- **[Document Storage Architecture](document-storage-architecture.md)**
- **[Secret Reference System](secret-reference-system.md)**
- **[Task Contract Gated Execution](../user-guide/tasks-and-kanban.md)**
- **[Reconciliation & Lock Strategy](lock-strategy.md)**
- **[Smithfile Data Flow](smithfile-data-flow.md)**
- **[Graphify Data Flow](graphify-data-flow.md)**
