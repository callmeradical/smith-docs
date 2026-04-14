# PRD Execution Flow

PRD issues have the most specialized execution path.

This diagram captures the desired end-to-end behavior for PRD review/refine execution.

```mermaid
sequenceDiagram
    autonumber
    participant Draft as External PRD Agent
    participant Op as Operator
    participant UI as Documents UI
    participant API as smith-api
    participant GH as GitHub API
    participant RC as Reconcile Engine
    participant DB as Loop Store

    Draft->>GH: Create PRD issue with initial story context
    Op->>UI: Trigger `request-review`
    UI->>API: POST /issues/{n}/flows/request-review
    API->>GH: Fetch primary issue context
    API->>GH: Fetch linked and cross-referenced issues
    GH-->>API: Full context graph (primary + references)
    API->>RC: reconcile labeled smith:request-review
    RC->>DB: Create/reuse review loop with PRD context metadata
    RC->>RC: Validate implementation readiness across full context
    alt PRD valid
        RC->>RC: target lifecycle = smith:ready
    else PRD invalid
        RC->>RC: target lifecycle = smith:refine
        RC->>RC: Build findings and refinement guidance
    end
    RC-->>API: findings comment + label mutations
    API->>GH: Post feedback comment
    API->>GH: Replace lifecycle labels

    Op->>UI: Trigger `refine`
    UI->>API: POST /issues/{n}/flows/refine
    API->>RC: reconcile labeled smith:refine
    RC->>RC: Build refine loop from issue + comments + references
    RC->>DB: createOneLoop(source_type=github_issue_refine)
    DB-->>RC: refine loop completes with refinement output
    RC->>GH: Update issue with refined user stories and change summary
    RC->>GH: Replace lifecycle labels to smith:ready

    Op->>UI: Trigger `run`
    UI->>API: POST /issues/{n}/flows/run
    API->>RC: Policy checks + ready gate + guardrails
    alt Run accepted
        RC->>DB: createOneLoop(source_type=github_issue)
        RC-->>API: lifecycle=smith:in-progress + loop_id
        API->>GH: Replace labels to in-progress state
    else Run rejected
        RC-->>API: reason + rejection feedback
        API->>GH: Post rejection comment
    end
```

PRD-specific behaviors:

- `request-review` builds readiness findings from primary issue context plus linked/cross-referenced issues.
- `refine` creates a dedicated refine loop (`source_type=github_issue_refine`) and promotes to `smith:ready` after refinement updates are applied.
