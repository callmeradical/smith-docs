---
id: git-centric-workflows
title: Requirements as Issues (RaI) - GitHub-Centric Autonomous Workflows
status: draft
doc_type: prd
source_doc: docs/planning/proposed/git-centric-workflows.md
target_branch: main
owner: lars
---

# PRD: Requirements as Issues (RaI) - GitHub-Centric Autonomous Workflows

## Problem Statement
The current Smith architecture relies on internal document storage (Postgres/Etcd) to manage Product Requirements Documents (PRDs). This creates a "Dual Source of Truth" problem: developers write code in Git, but their "Intent" (the PRD) is trapped inside the Smith API's database. Forcing requirements into a specific Git-resident file (`prd.json`) adds unnecessary friction. Furthermore, the "vcluster per developer" deployment model is resource-heavy and complex to manage at scale.

## Solution
Smith will pivot to a **Requirements as Issues (RaI)** model on a **Multi-Tenant Platform**. The single source of truth for all "Intent" is the **GitHub Issue body** (labeled `prd`). A centralized **Smith API** acts as an "Issue Ingress Controller" and "Multi-Tenant Dispatcher." It watches for **Intelligent Labels** (e.g., `smith:review`, `smith:ready`) and dispatches isolated **Smith-Replica (Worker)** pods into specific developer namespaces or vclusters. This model combines centralized management and GitHub-native workflows with isolated, secure execution.

## User Stories
1.  **As a developer**, I want to define my requirements directly in a GitHub Issue, so that I can iterate on my "Intent" without the friction of Git commits.
2.  **As a developer**, I want to trigger Smith by simply adding a `smith:ready` label to a GitHub issue, so that I don't have to leave my existing workflow.
3.  **As an operator**, I want to run a single Central Smith API that manages work for multiple developers, so that I can reduce infrastructure costs and simplify maintenance.
4.  **As a developer**, I want Smith to autonomously generate short-lived installation tokens via a GitHub App, so that my repository access is secure and follows the principle of least privilege.
5.  **As a developer**, I want my worker pods to run in my isolated namespace, so that my compute resources and secrets are protected while still being managed by the central Smith API.
6.  **As a project lead**, I want Smith to snapshot the issue body at the moment a loop starts, so that the agent has a frozen, consistent contract to work against.
7.  **As a developer**, I want Smith to **review my PRD** when I add a `smith:review` label, so that I get technical recommendations and architecture gap analysis.
8.  **As a project lead**, I want to set a `MaxIterations` limit for loops, so that I can prevent runaway costs and infinite agent loops.

## Implementation Decisions
*   **Centralized Control Plane:** A single `smith-api` instance handles all GitHub webhooks and loop orchestration for the cluster.
*   **Multi-Tenant Dispatcher:** A new service in `smith-api` that schedules pods into specific namespaces based on `Project` metadata (`target_namespace`).
*   **Module: Issue Ingress Reconciler:** Watches for GitHub Issue events and maps labels to specialized Smith skills.
*   **Module: Ephemeral Context Injector:** Snapshots the GitHub Issue body and materializes it as a virtual file (`.smith/loop/input/prd.json`) in the worker pod.
*   **Module: GitHub App Client:** Handles JWT generation and installation token exchange for dynamic, short-lived repo access.
*   **Module: Safety Guardrails:** Implements iteration limits to prevent runaway loops.
*   **Interface Change: `/v1/projects`:** Update schema to include `TargetNamespace`, `GitHubAppID`, `GitHubInstallationID`, and `MaxIterations`.
*   **State Machine:** `smith:review` (Audit) -> `smith:refine` (Architect) -> `smith:ready` (Builder) -> `smith:in-progress` (Active Implementation).

## Testing Decisions
*   **Multi-Tenant Integration Tests:** Verify that the central API can spawn loops in two different namespaces simultaneously and that they remain isolated.
*   **Ingress Tests:** Simulate GitHub labels and verify that the reconciler correctly triggers the dispatcher.
*   **Contract Tests:** Test the Markdown-to-PRD parser against various issue structures.

## Out of Scope
*   **Requirements as Files:** Storing PRDs as files in the Git repository is out of scope.
*   **Public SaaS:** This PRD focuses on an internal "Private SaaS" model within a single company's infrastructure.
