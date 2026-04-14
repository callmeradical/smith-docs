# User Story Execution Flow

User-story issues use the standard execution path.

```mermaid
sequenceDiagram
    autonumber
    participant Op as Operator
    participant UI as Documents UI
    participant API as smith-api
    participant GH as GitHub API
    participant RC as Reconcile Engine
    participant DB as Loop Store

    Op->>UI: Trigger `request-review`
    UI->>API: POST /issues/{n}/flows/request-review
    API->>GH: Fetch issue context
    GH-->>API: Issue payload + labels
    API->>RC: reconcile labeled smith:request-review
    RC->>RC: Validate issue intent
    RC->>DB: Reuse active loop by source_ref or create remediation loop
    RC-->>API: lifecycle=smith:ready + feedback comment
    API->>GH: Post feedback comment
    API->>GH: Replace labels to ready state

    Op->>UI: Trigger `run`
    UI->>API: POST /issues/{n}/flows/run
    API->>GH: Fetch issue context
    API->>RC: reconcile labeled smith:run
    RC->>RC: Enforce policy, ready gate, guardrails
    alt Run accepted
        RC->>RC: Build draft via GitHubIssueToDraft
        RC->>DB: createOneLoop(source_type=github_issue)
        RC-->>API: lifecycle=smith:in-progress + loop_id
        API->>GH: Replace labels to in-progress state
    else Run rejected
        RC-->>API: reason + rejection feedback comment
        API->>GH: Post rejection comment
    end
```

`review`, `refine`, and `ready` actions for user-story are lifecycle transitions with no type-specific loop creation.
