# @kaihuman/mcp-worker

A hosted MCP connector at `https://mcp.kaihuman.com/mcp`. Claude (web, desktop, mobile, Claude Code)
and other MCP clients use it to read and change widgets: add a todo, move a vacation, check in a
habit, start the timer, log a meter reading.

It works on the same files as the apps. Each tool call reads a widget file from the user's GitHub
repository, changes it with the shared `@kaihuman/formats` code and saves it as one commit. The
apps show the change at their next sync. Nothing of a widget is stored in the worker.

For the knowledge base, ideas and business files in a local clone, use [`kb-mcp`](../kb-mcp/README.md).

## Connect an agent

- **Claude:** Settings → Connectors → Add custom connector, address `https://mcp.kaihuman.com/mcp`.
- **Claude Code:** `claude mcp add --transport http kaihuman https://mcp.kaihuman.com/mcp`, then `/mcp`
  to sign in.
- **Other clients:** any client with remote (Streamable HTTP) MCP servers and OAuth; give it the
  same address.

The first use opens a browser: confirm the app, sign in with GitHub, choose the repository. To work
on another repository, disconnect and connect again. To end access, disconnect in the client, or
revoke the app on GitHub (Settings → Applications).

## Tools

| Area | Tools |
| --- | --- |
| All widgets | `list_widgets`, `read_widget`, `create_widget`, `delete_entry`, `dashboard_place_widget`, `dashboard_remove_widget` |
| Todos | `find_todos`, `todo_add`, `todo_update`, `milestone_save` |
| Action log | `action_log_add`, `action_log_update` |
| Events, vacation, travel | `event_save`, `vacation_update`, `vacation_save_destination`, `travel_save_trip`, `travel_save_step`, `travel_set_currency` |
| Habits and time | `habit_check_in`, `timer_start`, `timer_stop`, `time_add`, `time_add_break`, `time_set_day` |
| Numbers | `budget_add`, `stocks_add`, `meter_add`, `meter_add_reading`, `collection_add_row`, `collection_set_columns` |
| Library | `bookmark_save`, `read_later_add`, `read_later_mark`, `prompt_save`, `command_save`, `world_clock_add`, `rss_add_feed` |
| Settings | `board_overview_update`, `palette_save_entry` |

`*_save` tools add an entry when `id` is left out and change that entry otherwise. Todos and log
lines without a `file` go to the inbox.

How they behave:

- **Nothing is overwritten.** When another device saved in between, the worker reads the file again
  and applies the change to the new text.
- **Stale ids fail.** An id whose entry changed or is gone returns an error that tells the agent to
  read again. It never hits a neighbour.
- **Dates are the user's.** The browser's time zone is stored at sign-in and decides what "today" is.
  After moving to another zone, connect again.
- **Broken files stay as they are.** A JSON widget that does not parse is not rewritten.

Limits: encrypted widgets (`.enc`) cannot be opened. Articles of an RSS widget are not fetched, only
its feeds are managed. Deleting a whole widget file is left to the console.

## Access and storage

- OAuth 2.1 by `@cloudflare/workers-oauth-provider`: PKCE, a consent page per client, rotating
  refresh tokens, client metadata documents and dynamic registration. A connection ends after 90
  days without use.
- KV (`OAUTH_KV`) holds registered clients, token hashes and, per connection, the GitHub token, the
  repository name and the time zone, encrypted with a key that only the client's token can unwrap.
- Logs contain tool names and error types, never content.

## Set up production

Run the commands in `apps/mcp-worker`.

1. **Create a GitHub App** at <https://github.com/settings/apps/new> (for an organisation: its
   settings → Developer settings → GitHub Apps):
   - Callback URL: `https://mcp.kaihuman.com/callback`
   - Keep "Expire user authorization tokens" on. Turn the webhook off.
   - Repository permissions: **Contents: Read and write**. Nothing else.
   - "Any account" if others should be able to connect; otherwise "Only on this account".

   Create a client secret, and install the app on the repository the console syncs to. A GitHub App
   reaches only the repositories it is installed on. The auth-worker's OAuth app cannot be reused:
   its callback belongs to another host, and its tokens reach every repository.
2. **Create the KV namespace** and put its id in `wrangler.jsonc` in place of
   `<set after wrangler kv namespace create>`; commit it:

   ```sh
   pnpm exec wrangler login
   pnpm exec wrangler kv namespace create OAUTH_KV
   ```

3. **Deploy**: merge to `main`, or run `pnpm run deploy`. The custom domain is created with it.
4. **Set the secrets**:

   ```sh
   pnpm exec wrangler secret put GITHUB_CLIENT_ID
   pnpm exec wrangler secret put GITHUB_CLIENT_SECRET
   pnpm exec wrangler secret put GITHUB_INSTALL_URL   # https://github.com/apps/<app>/installations/new
   ```

   `GITHUB_INSTALL_URL` is optional and not confidential; the sign-in links to it when a repository
   is missing.
5. **Check**: `curl -i -X POST https://mcp.kaihuman.com/mcp` answers 401 with a `WWW-Authenticate`
   header. Then add the connector in Claude.

Later changes deploy through `.github/workflows/deploy-mcp-worker.yml`.

## Develop

Copy `.dev.vars.example` to `.dev.vars`, fill in a GitHub App whose callback URL is
`http://localhost:8789/callback`, and run `pnpm run dev`. Then:

```sh
claude mcp add --transport http kaihuman-dev http://localhost:8789/mcp
```

`pnpm test` runs the tools and the whole sign-in against an in-memory GitHub.
