# Lifecycle Transition Rules

These transition rules apply to all issue types.

Allowed transitions:

- `none` -> `review`
- `review` -> `review` or `refine`
- `refine` -> `refine` or `ready`
- `ready` -> `ready` or `in-progress`
- `in-progress` -> `in-progress`

Rejected transitions return `invalid-transition` or `conflicting-lifecycle-state`.

```mermaid
sequenceDiagram
    autonumber
    participant Op as Operator
    participant API as smith-api
    participant RC as Reconcile Engine
    participant GH as GitHub API

    Op->>API: Apply lifecycle label (`review`/`refine`/`ready`/`in-progress`)
    API->>RC: resolveGitHubLifecycleTransition(payload, incomingLabel)
    RC->>RC: Detect prior stage from existing labels
    RC->>RC: Validate contiguous and allowed transition
    alt Transition rejected
        RC-->>API: status=rejected, reason=invalid-transition/conflicting-lifecycle-state
    else Transition accepted
        RC-->>API: status=reconciled + labels_to_add/remove
        API->>GH: Replace labels to effective lifecycle stage
    end
```

`run` enforcement:

- When policy `require_ready_state_for_run=true`, `smith:run` is rejected unless effective state is exactly `smith:ready`.
- Successful `run` mutates lifecycle to `smith:in-progress`.
