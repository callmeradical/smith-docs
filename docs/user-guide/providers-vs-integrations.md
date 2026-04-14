# Providers vs Integrations

Use this terminology consistently across Smith:

- **Provider**: an agent/LLM runtime configuration used to execute loops.
  - Examples: Codex/OpenAI, Claude/Anthropic, Gemini.
  - Managed through provider profiles (`/v1/providers`, `smith provider ...`).
- **Integration**: an external system connector discovered/managed by Smith.
  - Examples: GitHub App today, future Jira/Linear/etc.
  - Managed through integration endpoints (`/v1/integrations`, `smith integration ...`).

Rule of thumb:

- If it controls model/runtime credentials and defaults, it is a **provider**.
- If it connects to an external product and syncs/issues/repos/webhooks, it is an **integration**.
