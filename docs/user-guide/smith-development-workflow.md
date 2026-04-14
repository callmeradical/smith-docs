# Smith Development Workflow

This document describes the end-to-end workflow for developing with smith, including the self-hosting case where smith develops itself.

The cycle is tight: **PRD → task contracts → loop execution → PR → remediation → merge**.

Significant architectural decisions produce ADRs, and ADRs produce guardrail SIGNs that improve future loop execution.

## The Core Loop

### 1. Write the PRD

Author a PRD as markdown describing the feature, fix, or change. Use the `/smith-prd` skill for structured authoring with smith's validation rules built in.

The PRD includes:
- **Overview**: problem and solution summary
- **Stories**: scoped units of work with acceptance criteria
- **Quality gates**: commands that must pass (`mise run test:unit`, `mise run lint`, `mise run build`)

PRDs reference relevant ADRs when the work implements or depends on an architectural decision.

For PRD authoring details, see [PRD Authoring Workflow](prd-authoring-workflow.md).

### 2. Submit PRD — Smith Decomposes into Task Contracts

```
smith prd submit --file .agents/tasks/prd-<slug>.md
```

Or from a GitHub issue:

```
smith prd submit --issue owner/repo#123
```

Smith automatically:
1. Parses and validates the PRD markdown (see [validation rules](prd-authoring-workflow.md))
2. Decomposes each story into a **task contract** — smith's intermediate execution unit
3. Each task contract inherits: objective, acceptance criteria, validation commands, disposition, and source traceability
4. Task contracts are auto-approved for immediate loop execution
5. Task status syncs with loop lifecycle: `draft → approved → running → completed/blocked`

The task contract is the bridge between spec and execution. It is a first-class resource stored in etcd (per [ADR-0019](../adrs/0019-accepted-task-contract-gated-loop-execution.md)) that gates loop creation.

### 3. Loop Execution

Each approved task contract triggers a loop. Smith-core creates a Kubernetes Job (replica) per task.

The replica:
1. Clones the repository
2. Reads `GUARDRAILS.md` (accumulated SIGNs from past ADRs)
3. Plans the implementation
4. Modifies files
5. Runs quality gates
6. Commits, pushes a branch, and creates a PR

Branch naming: `smith-loop-<loop-id>` when branching from main, or reuses an existing feature branch.

Loop state is tracked in etcd. The journal records all actions for traceability and replay.

### 4. PR Review

The operator reviews the pull request.

- **If accepted**: merge and proceed to step 6.
- **If changes requested**: leave review comments describing what needs to change, then proceed to step 5.

### 5. Remediation Loop

PR feedback triggers a new loop that commits back to the **same branch**, updating the PR in place.

1. Operator triggers `/smith review-request` on the original GitHub issue (or applies the `smith:review-request` label)
2. Smith looks up the most recent active loop by `source_ref`
3. If an active loop exists, it is reused; otherwise a new remediation loop is created with `source_type: github_issue_review_request`
4. The replica fetches the same branch, reads PR feedback context, makes fixes, and pushes
5. The PR updates automatically with new commits
6. Back to step 4 — review again

This is a tight loop: **review → feedback → remediation → same branch → review** until the PR is accepted and merged.

### 6. ADR and Guardrail Update

After merge, if the work involved a significant architectural decision:

1. Draft an ADR at `docs/adrs/NNNN-accepted-<slug>.md`
2. Identify the SIGN it produces — what trigger, instruction, and reason should future loops follow?
3. Add the SIGN to `GUARDRAILS.md` with provenance pointing to the ADR
4. Commit separately from application code

**When to draft an ADR**: if the decision would produce a new SIGN in `GUARDRAILS.md`, it deserves an ADR. Examples:
- New system boundary or data flow
- New deployment pattern
- Pattern that future loops must follow
- Retiring or replacing an existing approach

The ADR captures the *why* (context, decision, consequences). The SIGN captures the *what to do* (trigger, instruction, reason, provenance). Future loops read `GUARDRAILS.md` and operate under the accumulated SIGNs.

For the guardrails pattern, see [Guardrails for Smith](../developer-guide/guardrails-smith.md).

## Flow Diagram

```
Human writes PRD
       ↓
smith prd submit → decomposes into task contracts (auto-approved)
       ↓
Each task contract → loop → K8s Job → PR created
       ↓
Human reviews PR
       ↓
  ┌─ accepted → merge → [ADR + SIGN if significant] → done
  │
  └─ changes requested
       ↓
  /smith review-request on issue
       ↓
  Remediation loop → same branch → PR updates
       ↓
  Human reviews again (repeat until accepted)
```

## Self-Hosting Notes

When smith develops itself, a few properties emerge:

**Bootstrapping**: smith runs under its deployed capabilities. New features being built are not available to the loop building them. Validation is two-phase: (1) CI passes, (2) post-deploy integration confirms smith-on-smith works.

**Guardrail recursion is safe**: new SIGNs added to `GUARDRAILS.md` are read by the next loop as repo context. The currently running loop operates under the old set. No mid-execution destabilization.

**High-signal feedback**: every remediation loop against the smith repo is direct feedback about smith's own execution model. Failure patterns that trigger remediation today become SIGNs that prevent them tomorrow.

## Related Documents

- [PRD Authoring Workflow](prd-authoring-workflow.md)
- [Guardrails for Smith](../developer-guide/guardrails-smith.md)
- [Context Engineering for Smith](../developer-guide/context-engineering-smith.md)
- [Loop Ingress and CLI](../developer-guide/loop-ingress-and-cli.md)
- [Issue Execution Flows](../issue-execution-flows/index.md)
