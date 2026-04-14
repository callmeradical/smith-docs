# Comment Poller Operations Guide

The comment poller is a background process in `smith-api` that periodically polls GitHub issue comments for `/smith` commands. It is designed for PAT-authenticated installations where GitHub webhooks are unavailable.

Source: `cmd/smith-api/comment_poller.go`

## When to Use

Use the comment poller when:

- Smith is connected to GitHub via a Personal Access Token (PAT) rather than a GitHub App.
- Webhooks cannot be configured (firewall restrictions, on-premises GitHub, etc.).
- You need `/smith run`, `/smith cancel`, `/smith status`, and freeform `/smith` commands to work from issue comments.

Do not enable the comment poller when a GitHub App is connected and webhooks are functional. The poller automatically skips its cycle when it detects a connected GitHub App installation.

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `SMITH_COMMENT_POLL_ENABLED` | `false` | Enables the background comment polling loop. |
| `SMITH_COMMENT_POLL_INTERVAL` | `5m` | Interval between poll cycles. Accepts Go duration syntax (`30s`, `2m`, `10m`). |

Both variables are read at startup from the environment. The poller starts as a background goroutine when `SMITH_COMMENT_POLL_ENABLED` is `true`.

## How It Works

### Poll Cycle

Each poll cycle:

1. **GitHub App check**: If a GitHub App is connected and has an active installation, the entire cycle is skipped (webhooks handle comment events).
2. **Enumerate active loops**: Scans all loops in `unresolved` or `running` state that have `source_type: "github_issue"`. Each loop's anomaly is checked for a valid `source_ref` in `owner/repo#number` format.
3. **Resolve credentials**: For each tracked issue, resolves the PAT credential from the project's credential store.
4. **Fetch new comments**: Calls `GetIssueCommentsSince` with a watermark timestamp to fetch only new comments since the last poll.
5. **Process commands**: Parses each comment for `/smith` commands. Skips comments from the PAT user (to avoid processing our own badge responses).
6. **Update watermarks**: Stores the highest processed comment ID and timestamp in the anomaly metadata (`comment_poll_last_id`, `comment_poll_last_at`).

### Supported Commands

| Command | Behavior |
|---|---|
| `/smith run` | Creates a new loop for the issue. Fetches the issue title/body, binds a task contract, and posts an ACK badge. |
| `/smith cancel` | Finds the active loop for the issue's source ref and cancels it. Posts an ACK or BLOCKER badge. |
| `/smith status` | Looks up loop status for the issue's source ref and posts a status badge comment. |
| `/smith <text>` | Freeform command. Creates a loop with the comment text as the description. |

### Operator Gate

If `approvedOperators` is configured on the server, only comments from approved operators are processed. Comments from unapproved users are silently skipped (the watermark still advances past them).

### Watermark Tracking

The poller maintains per-issue watermarks to avoid reprocessing comments:

- `comment_poll_last_id`: The highest GitHub comment ID processed for this issue.
- `comment_poll_last_at`: The RFC3339 timestamp of the latest processed comment.

These are stored in the anomaly's metadata map and persisted to the state store. On the first poll for a new issue, the poller uses the anomaly's `created_at` timestamp as the initial `since` value.

## Monitoring

### Log Messages

The comment poller logs errors at the `[comment-poll]` prefix:

- `[comment-poll] <source_ref>: resolve credential: <error>` -- PAT credential lookup failed.
- `[comment-poll] <source_ref>: fetch comments: <error>` -- GitHub API call failed.
- `[comment-poll] fetch issue <source_ref>: <error>` -- Failed to fetch issue details for a `/smith run` command.

### Audit Records

Each `/smith run` command processed by the poller creates an audit record:

```json
{
  "actor": "comment-poll",
  "action": "github-issue-comment-run",
  "metadata": {
    "repository": "<owner/repo>",
    "issue_number": "<number>",
    "project_id": "<id>",
    "actor": "<github_user>",
    "command": "run",
    "source": "comment-poll"
  }
}
```

Filter audit logs for `actor=comment-poll` to track all poller-initiated actions.

### Health Indicators

- **Stale watermarks**: If `comment_poll_last_at` for an issue is significantly older than the poll interval, the poller may be failing silently. Check API logs for `[comment-poll]` errors.
- **Skipped cycles**: If a GitHub App is connected, all poll cycles are skipped. This is expected behavior and not an error.
- **No tracked issues**: If `activeGitHubIssueLoops` returns empty, the poller has nothing to poll. This happens when no loops with `source_type: "github_issue"` are in `unresolved` or `running` state.

## Interaction with GitHub App

The comment poller and GitHub App webhooks are mutually exclusive by design:

- When a GitHub App is connected, the poller's `processCommentPoll` method checks `s.githubApp.connectedGitHubAppInstallation()` and returns early if connected.
- This prevents duplicate command processing when both mechanisms are theoretically active.
- If you migrate from PAT to GitHub App, you can leave the poller enabled -- it will auto-disable itself once the app is connected.
