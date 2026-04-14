# Knowledge Graph (graphify)

Smith builds a structural and semantic map of your codebase before each loop starts. This map is called the knowledge graph. It is produced by a tool called graphify and stored at `.smith/loop/graph.json` inside the workspace. The agent reads this file before reading any source files, which keeps loops faster and more architecturally aware.

## What the knowledge graph is

The knowledge graph is a JSON file containing nodes and edges. Each node represents a unit of code — a file, function, type, or endpoint. Each edge represents a relationship between two nodes, such as a function call, a type reference, or an import. Communities of closely related nodes are grouped and labeled automatically.

The result is a compressed view of your codebase's structure that the agent can query in a single read, rather than opening dozens of individual files.

## How it is built

When a loop starts, smith checks whether a graph already exists in the workspace. If not, it runs graphify against the cloned repository using AST extraction. Graphify is installed in the replica container image automatically — you do not need to install or configure anything.

If graphify is not available or extraction fails, the loop continues without a graph. The graph is optional and never blocks execution.

## What the agent does with it

The agent's task list begins with:

> If Knowledge Graph exists, query it to understand codebase architecture before reading files.

This is step 1, before the agent reads guardrails, the PRD, or any source code. Querying the graph lets the agent locate relevant files and understand their relationships without opening each one individually. This reduces the number of file reads needed and keeps the agent focused on the parts of the codebase that matter for the current story.

## Push webhooks keep the graph fresh

When you push to the default branch of a connected repository, smith receives a GitHub push webhook and dispatches a background `graph_build` loop for that project. This loop re-runs graphify against the updated code and writes a new `graph.json` to the workspace cache.

The next time a loop runs for that project, it finds the cached graph and skips the build step entirely. The graph reflects your most recent push.

## Multi-repo projects

If your project spans multiple repositories, smith merges the per-repo graphs into a single supergraph before the agent starts.

The merge works in two phases:

1. All nodes from each repo are combined, with node IDs prefixed by repository name to avoid collisions.
2. Cross-repo edges are discovered by matching exported identifiers — function names, type names, and endpoints that appear in more than one repository are connected with a `cross_repo_match` edge.

The agent receives one unified graph covering all repositories in the project, with cross-repo relationships made explicit.

## Benefits

- **Fewer file reads.** The agent consults the graph first and opens only the files it needs, rather than exploring the codebase by trial and error.
- **Better architectural awareness.** The agent sees how modules relate to each other before making changes, which reduces the chance of edits that break call sites or violate layer boundaries.
- **Lower token usage.** A graph query is far smaller than reading many source files in full. Loops that use the graph stay within context limits more easily on large codebases.
- **Stays current automatically.** Push webhooks rebuild the graph whenever you merge new code, so the agent always works from an up-to-date picture of your project.
