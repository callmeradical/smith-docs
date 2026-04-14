# Platform Setup and Prerequisites

Before you can run Smith locally or in a cluster, there are several key dependencies and credentials that must be configured. This page details the "baseline" requirements for the platform to function.

## 🔑 Required Credentials

Smith requires two primary types of credentials to interact with your code and perform autonomous engineering tasks.

Terminology:

- **Provider** = agent/LLM runtime profile.
- **Integration** = external system connector (for example GitHub App).

### 1. GitHub Personal Access Token (PAT)
Smith needs a GitHub PAT to perform Git operations on your behalf.
- **Why?**: Smith clones your repository into an ephemeral workspace, creates implementation branches, and pushes commits or creates Pull Requests.
- **Permissions**:
  - For Classic Tokens: `repo` scope is required.
  - For Fine-Grained Tokens: `contents:write`, `pull_requests:write`, and `metadata:read` are required.
- **Setup**: Once you have a token, you will provide it to Smith during the **Project Configuration** phase or via the `smith` CLI.

### 2. LLM Provider API Key
Smith uses Large Language Models (LLMs) to plan and implement changes.
- **Supported Providers**: OpenAI (Codex), Anthropic (Claude), and Google (Gemini).
- **Setup**:
  - You must have an active API key from your chosen provider.
  - This key is stored securely as a **Secret** within the Smith platform and linked to a **Provider Profile**.
  - *Note*: Use the Smith Console or `smith provider add` to configure these keys.

> **🚧 Status Note:** We are currently implementing native **OAuth** support for identity sign-in and selected provider/integration flows to simplify onboarding and improve security. API-key based provider runtime auth remains primary in the current phase.

---

## 🛠️ Local Tooling Dependencies

To build and run Smith on your local machine, you should have the following tools installed:

- **mise** (Required): Task runner and tool version manager. Manages Go, Node, and golangci-lint runtimes. All build, test, and deploy commands go through `mise run`.
- **Go (1.25+)**: For building the Smith backend services (managed by mise).
- **Node (22+)**: For frontend build and test workflows (managed by mise).
- **Docker**: For running Smith containers and local dependencies (etcd, Postgres).
- **kubectl**: For interacting with your local Kubernetes cluster.
- **Helm**: For deploying Smith components.
- **act**: Required for running CI jobs locally (used by `mise run ci:act`).

---

## 🏗️ Infrastructure Requirements

Smith is a distributed system and requires a "substrate" to run:

1. **Kubernetes Cluster**: Docker Desktop Kubernetes, `k3d`, or `minikube` are all supported for local development.
2. **etcd**: Used as the authoritative state machine for loops and tasks.
3. **PostgreSQL**: Used for storing document metadata and platform settings.
4. **Garage (S3)**: S3-compatible object storage used for document content blobs.

*Note: The local `mise run` workflow handles the deployment of these infrastructure dependencies automatically.*

---

## ✅ Ready to start?

If you have your GitHub PAT and LLM API Key ready, proceed to the **[Getting Started](getting-started.md)** guide to set up your environment.
