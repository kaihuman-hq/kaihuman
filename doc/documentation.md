# CLI Documentation

Install a prebuilt binary: `curl -fsSL https://kaihuman.com/install.sh | sh` (macOS, Linux; checksum-verified, goes to `~/.local/bin`).

## Installation

```sh
cd apps/cli
cargo build --release
# Binary: target/release/kaihuman
```

## Usage

```sh
cli          # Launch TUI
kaihuman server   # Start local AI proxy server (default port 4000)
kaihuman server --port 3000

kaihuman capture "TIL ..."        # Capture a knowledge note to .kh/raw/
echo "note" | kaihuman capture    # …or read from stdin (used by the desktop overlay)
kaihuman capture                  # …or open $EDITOR for a multi-line note

kaihuman idea "Offline sync"      # New idea in .kh/ideas/ (first line = title)
kaihuman ideas                    # Overview of open ideas
kaihuman ideas log <slug> "…"     # Add a log entry (see below for all commands)
kaihuman todo list                # Active todos across all lists (see below)
kaihuman skills install           # Install the kh-ideas and kh-todos skills for every agent
```

## `kaihuman capture` — knowledge quick-capture

Writes a free-text note to `.kh/raw/` in the active repo as an OKF-aligned
markdown file (front matter `title`, `url`, `date`, `processed: false`, `tags: [general]`;
title and slug derived from the first line), later
folded into the journal + wiki by `/kb-ingest`.

It is **offline-safe**: every capture is written to a local spool (in the CLI
config dir) *before* the network push. If a push fails, the note stays on disk
and the next capture flushes the whole backlog to GitHub, oldest first.

Text is resolved from CLI args, else piped stdin, else `$EDITOR`. This is the
engine behind the Hyprland `Super+K` overlay — see
[`apps/cli/scripts/README.md`](../apps/cli/scripts/README.md).

The command palettes (browser extension and the magic-palette plugin) write the same kind of file
with `>q` — or by choosing **Capture “…”** under whatever is typed into the main search. They push
straight to GitHub with their own token and have no offline spool: a failed push shows the error
and leaves the text in the input to try again.

## `kaihuman idea` and `kaihuman ideas` — product ideas

One Markdown file per idea in `.kh/ideas/<slug>.md` (design and format: [`doc/ideas.md`](ideas.md)).
Agents use the same commands through the `kh-ideas` skill.

| Command | Does |
|---|---|
| `kaihuman idea [TEXT…] [--slug S] [--product P] [--tag T]… [--by A]` | New `seed` idea; text from args, stdin or `$EDITOR`; first line = title, rest = braindump |
| `kaihuman ideas [--status S] [--product P] [--all] [--json]` | Overview grouped by status; closed ideas only with `--all` |
| `kaihuman ideas show <slug> [--json]` | The file, or its parsed fields |
| `kaihuman ideas find <words…> [--json]` | Best matches first |
| `kaihuman ideas log <slug> <text…> [--by A]` | Log entry at the top of `## Log` |
| `kaihuman ideas challenge <slug> <text…>` | Open challenge |
| `kaihuman ideas dump <slug> [text…]` | Append to `## Braindump` (stdin or `$EDITOR` without text) |
| `kaihuman ideas summary <slug> <text…>` | Replace the summary |
| `kaihuman ideas status <slug> <status> [--reason R] [--by A]` | `seed`, `exploring`, `committed`, `shipped`, `parked`, `dropped`; logged |
| `kaihuman ideas import [--by A]` | Apply `kh-idea` hand-off blocks from stdin or `$EDITOR` |
| `kaihuman ideas path [slug]` | Path in the local clone |
| `kaihuman skills install [--dir D]` | Write the `kh-ideas` and `kh-todos` skills to `~/.claude/skills/` and `~/.agents/skills/` |

Reads pull the local clone first. Writes go through the GitHub contents API: creates never
overwrite, edits are checked against the file's `sha`. Offline, or on a GitHub error, a write is
queued in the spool (`ideas/`) and replayed in order before the next write.

## `kaihuman todo` — agent todo CLI

Todos are checkbox lines in `*.todos.md` files in the active repo. Reads go through the GitHub API, so agents see the latest state. Agents use the same commands through the `kh-todos` skill.

| Command | Action |
|---|---|
| `kaihuman todo lists` | Every `*.todos.md` with counts. Inbox = `.kh/inbox.todos.md` (`.lifeos/` if no `.kh/`) |
| `kaihuman todo list [--list inbox\|<name>\|<path>\|all] [--status active\|open\|in-progress\|done\|rejected\|any] [--due overdue\|today\|week\|YYYY-MM-DD] [--tag t] [--limit n]` | Default: all lists. Active = open + in progress. `week` = due within 7 days, overdue included |
| `kaihuman todo show <id>` | One todo |
| `kaihuman todo add <text> [--list l] [--due d] [--tag t]… [--priority high\|super-high\|ultra-high] [--repeat rule] [--note text]` | `<name>` = `.kh/<name>.todos.md`, created if missing |
| `kaihuman todo add --stdin` | NDJSON, one object per line: text, list, due, tags, priority, repeat, note, plus optional id, status, created, updated. An id already in the repo is skipped, so re-runs are safe. One commit per file |
| `kaihuman todo update <id> [--text] [--due\|--no-due] [--priority\|--no-priority] [--add-tag] [--rm-tag] [--status]` | Change a todo |
| `kaihuman todo done <id>` | Complete it; a recurring todo moves to its next due date |
| `kaihuman todo move <id> --to <list>` | One commit |
| `kaihuman todo rm <id>` | Delete it |
| `kaihuman todo assign-ids` | Give every todo without an id one. One commit |

All commands accept `--json`. A todo is `{id, list, status, text, tags[], priority, due, repeat, created, updated, note}`. With `--json`, errors go to stderr as `{"error":{"code","message"}}`. Exit codes: 0 ok, 1 error, 2 usage, 3 not found, 4 conflict after retry. Any write gives the todos in the files it touches an `::id::`. Files in the old `# Group` format are read but not written.

## `kh` — agent CLI

`kh` (`apps/kh`) is the agent-first CLI over a kaihuman repository, worked on through a local git
clone that it keeps in sync (or GitHub's API with `--api`, or a plain folder with `--dir`).
It is also the desktop palette's plugin process (`kh palette serve`) and the browser extension's
native host; setup is in [`palette-guide.md`](palette-guide.md). The `kaihuman` TUI above is a
separate program. Output below is from `kh --help` of the magic build the code was ported from;
the commands `palette` and `native-host` are added in this repository.

```sh
curl -fsSL https://kaihuman.com/kh-install.sh | sh   # latest kh-v release (or: cargo install --locked --path apps/kh)
                       # adds ~/.local/bin to PATH in your shell config (--no-modify-path: skip)
kh update              # self-update from the latest kh-v release (--check: only report; --version X: pin)
kh doctor              # setup checks: kh on PATH, git, gh, token, repository, magic
kh help --agent        # one line per command, with its flags
kh status              # which repository or folder kh works on, and how it was chosen
kh auth login          # runs `gh auth login` (the GitHub CLI is a prerequisite); --repo o/n picks the repo
kh auth status         # token source (env, gh, keyring); exit 3 when it cannot read the repository
kh auth logout         # removes the old desktop-palette keyring token (`gh auth logout` logs gh out)
kh repo use owner/name # the current repository (shared with the palette: palette.json)
kh repo clone          # clone it to $XDG_DATA_HOME/kaihuman/repos/<owner>/<name> (--path: elsewhere or an existing clone)
kh repo status         # the clone: branch, ahead/behind, last fetch, changed files (no network)
kh repo sync           # fetch, rebase local commits, push (exit 4 on a real conflict)
kh --api todo list     # GitHub's contents API instead of the clone (KH_STORE=api)
kh --dir ~/code/notes todo list   # a plain folder: no pull, no push (--commit: git commit too)
kh todo add "Pay invoice" --due tomorrow --tag money
echo "an idea" | kh idea new
kh kb find "sync"
kh skills install      # the agent skill, for Claude Code and other agents
```

- **Output**: JSON lines when stdout is not a terminal (or `--json`), else a table (`--plain`
  forces the table). Exit codes: 0 ok, 1 error, 2 usage, 3 auth, 4 conflict, 5 not found,
  6 invalid.
- **Global options**: `--repo <owner/name>` (`KH_REPO`), `--dir <path>` (`KH_DIR`), `--api`
  (`KH_STORE=api`), `--json`, `--plain`, `--dry-run` (print changes, write nothing), `-y/--yes`
  (confirm destructive steps), `--commit` (`KH_COMMIT=1`; `--dir`: `git commit` each write),
  `-m/--message`, `-q/--quiet`.
- **The clone** (default store for a repository): reads fetch and fast-forward at most once per
  freshness window (`KH_FRESH_SECS`, `palette.json` `fresh_secs`, default 30 s; a failed fetch is
  a warning and the clone answers as it is); each write is one commit, pushed before kh returns.
  A rejected push rebases and retries; a conflicting rebase re-applies the change on the new
  content (the dropped commit stays under `refs/kh/retried`); a conflict that remains keeps the
  local commit and exits 4. Offline, the commit is kept (exit 1) and `kh repo sync` pushes it.
  Clone location: `KH_CLONES_DIR` or `$XDG_DATA_HOME/kaihuman/repos`, per repository
  `palette.json` `clones` (`kh repo clone --path`). Auth: your git credential helpers, then
  `gh auth git-credential` (or `KAIHUMAN_GITHUB_TOKEN`); git runs with hooks off and no prompts.
- **Command groups**: `status auth repo help file search note dash navbar todo log kb wiki idea
  dump prompt command skills bookmark settings later streams rss travel vacation tz habit event
  time stocks consumption csv sheet` and, for business: `business client project btime payment
  offer draft invoice expense contract vat doc share`. `kh <group> --help` lists the verbs.
- **Safety**: `command fill` prints and never runs; deleting needs `--yes` without a terminal;
  `file new` never overwrites.
- **GitHub token**: `KAIHUMAN_GITHUB_TOKEN`, else `gh auth token`, else the old desktop-palette
  keyring entry (`kaihuman-palette/github-token`, read only). kh writes no token.
- **Palette plugin**: `kh palette serve` speaks the magic palette protocol v1 on stdio (started
  by the plugin, not by hand); `kh native-host install <extension id>` registers the Chrome
  native host `com.kaihuman.palette`.

## TUI Key Bindings

### Main screen

| Key | Action |
|-----|--------|
| `l` | Login via browser (GitHub OAuth) |
| `s` | Select active repository |
| `n` | Add a quick note to active repo |
| `k` | Add a knowledge note to `.kh/raw/` (compiled by `/kb-ingest`) |
| `a` | Open AI prompt |
| `f` | Open file browser (syncs repo) |
| `d` | Open dashboard config view (syncs repo) |
| `i` | Ideas list: `Enter` opens, `n` new, `l` log entry, `r` refresh |
| `q` / `Ctrl+C` | Quit |

### AI Prompt

| Key | Action |
|-----|--------|
| `Tab` | Cycle provider: Claude → Copilot → Gemini |
| `Enter` | Send prompt |
| `Esc` | Back to main |

### AI Response

| Key | Action |
|-----|--------|
| `↑` / `↓` | Scroll response |
| `Esc` / `Enter` | Back to prompt |

### File Browser

| Key | Action |
|-----|--------|
| `↑` / `↓` | Navigate |
| `Enter` | Open file in editor |
| `Esc` | Back to main |

Recently-used files are marked with ★ and shown at the top.

### File Editor (nano-like)

| Key | Action |
|-----|--------|
| Any key | Edit text |
| `Ctrl+S` | Save file to local repo clone |
| `Esc` | Close without saving |

### Dashboard View

| Key | Action |
|-----|--------|
| `↑` / `↓` | Navigate entries |
| `Enter` | Open file in editor |
| `Esc` | Back to main |

Shows workspaces, theme, and all files referenced in `dashboard.config.json`.

## Local repo clone

When you open the file browser or dashboard view, the CLI automatically:

1. Clones `https://github.com/<owner>/<repo>` (shallow, depth 1) into
   `~/.config/cli/repos/<owner>/<repo>/` (Linux; `~/Library/Application Support/com.kaihuman.cli/` on macOS)
2. On subsequent opens it runs `git pull --ff-only` to sync.

`Ctrl+S` in the editor writes the file to the local clone, then commits and pushes it in the
background.

## Recent files

The last 20 opened files are stored in
`~/.config/cli/recent_files.json` (relative paths within the repo).

## AI providers

The CLI pipes your prompt via the `-p` flag to whichever CLI tool is on your `$PATH`:

| Provider | Command |
|----------|---------|
| Claude | `claude -p "<prompt>"` |
| Copilot | `copilot -p "<prompt>"` |
| Gemini | `gemini -p "<prompt>"` |

## dashboard.config.json

The CLI understands this structure:

```json
{
  "version": "1",
  "dashboards": [{ "id": "work", "name": "Work" }],
  "entries": [{ "path": "work/dashboard.md", "dashboard": "work" }],
  "theme": "dark",
  "files": ["inbox.md", "notes.md"]
}
```

`files` lists primary files always shown at the top of the dashboard view.

## Business documents: print offers and letters (console)

Offers, letters and invoices to print live as Markdown in the business folder. You keep only the
content; the console lays it out with narro (`@getnarro/pdf`, pinned `0.0.0`) and prints it in the
browser. Nothing is installed and no code from the repository runs.

**Company, once.** Sender, address, e-mail, phone, VAT id, tax number and bank come from
`.kh/business/business.yaml`. How documents look is its optional `print:` key, edited under
Business → Documents → Print settings:

```yaml
print:
  letterhead: din5008-b     # din5008-a | din5008-b | minimal
  paper: A4                 # A4 | Letter
  accent: "#0b6cf0"
  font: Inter               # Inter | Source Serif 4 | IBM Plex Sans
  website: example.com
  logo: assets/logo.svg     # SVG/PNG/JPEG/WebP, relative to .kh/business/
  bank_name: Musterbank
```

**One file per document:** `.kh/business/documents/<slug>.md` (slug: lowercase letters, digits,
dashes). YAML frontmatter between `---` lines, then the Markdown body:

```markdown
---
template: offer-whole-product   # offer (default) | invoice | offer-whole-product
client: muster-ag               # a slug from clients/, or an inline mapping (name, contact, address, vatId)
date: 2026-11-12
subject: Angebot – Komplettpaket
acceptance: true
items:
  - { description: Core, details: Pflicht, qty: 1, unit: Lizenz, price: 95000, vat: 19 }
  - { description: Vorteil Komplettpaket, qty: 1, unit: Pauschale, price: -75000, vat: 19 }
---

Sehr geehrter Herr Muster, …

![Diagramm](../assets/diagram.svg)

<!-- items -->

Mit freundlichen Grüßen
```

- All other frontmatter fields are narro's (`number`, `validUntil`/`validDays`, `paymentTerms`,
  `discount`, `reverseCharge`, …). A field set in the document wins over `business.yaml`
  (mappings such as `theme` merge).
- `<!-- items -->` places the items table; without it the table follows the body.
- Images are relative to `documents/` and must be files in the repository (SVG, PNG, JPEG, WebP);
  they are embedded into the page.
- `offer-whole-product`: no offer number, customer number or validity date printed; one price
  column; items with a negative price are credits that ladder down from "Summe der Einzelpreise"
  to the price; VAT as a note. A `---` in the body is a page break; the block from the heading
  `## Teil 1…` to the next `---` is set compact to fit one page. Optional keys:
  `summaryHeading` (default `Teil 1`) and `labels` (`steps` list, `subtotal`, `price`, `vatNote`,
  `listSum`, `priceColumn`, `netTotal`; German defaults).

**Print.** Business → Documents lists the files; open one for a live preview and **Print / Save as
PDF**. In the print dialog choose "Save as PDF", turn off the browser's headers and footers and
"fit to page". Chromium-based browsers give the exact layout (page footer, "Seite n von N");
Safari and Firefox support `@page` margin boxes less well. Problems (unknown client, missing image,
a field narro rejects) are listed with their field instead of the preview.

## Widget connector (`apps/mcp-worker`)

A hosted MCP server that lets Claude and other agents change widgets. In Claude: Settings →
Connectors → Add custom connector → `https://mcp.kaihuman.com/mcp`. In Claude Code:

```sh
claude mcp add --transport http kaihuman https://mcp.kaihuman.com/mcp
```

Tools, limits and set-up: `apps/mcp-worker/README.md`.

## Knowledge base MCP server (`apps/kb-mcp`)

A stdio MCP server that exposes a repo's `.kh/` knowledge base (falls back to `.lifeos/`) to Claude
Code or any MCP client. It works on a local clone — for example the CLI's
`~/.config/cli/repos/<owner>/<repo>`.

```sh
pnpm --filter @kaihuman/kb-mcp build
claude mcp add kaihuman-kb -- node /path/to/monorepo/apps/kb-mcp/dist/index.js --repo /path/to/clone
```

The repo path comes from `--repo`, then `KB_REPO_PATH`, then the current directory.

| Tool | Does |
|------|------|
| `kb_search {query, limit?}` | Ranks wiki pages (title, tags, `search.kb.json`, body) |
| `kb_read {page}` | A page by filename, slug or title, with its backlinks |
| `kb_list {type?, tag?}` | Pages with title, type, tags and updated date |
| `kb_index` | `index.kb.md` |
| `kb_log {limit?}` | Parsed `log.md` entries, newest first |
| `kb_add_raw {title, text, url?, tags?}` | Writes a new `raw/<epoch>-<slug>.md` source; nothing else is written |

See `apps/kb-mcp/README.md` for a `.mcp.json` snippet.

## Sign-in worker (`apps/auth-worker`)

The console signs in through a Cloudflare Worker that exchanges GitHub's one-time code for an
access token and redirects to the console with it. It has no storage and keeps no token.

```sh
pnpm --filter @kaihuman/auth-worker dev      # http://localhost:8787, reads .dev.vars
pnpm --filter @kaihuman/auth-worker run deploy
```

See `apps/auth-worker/README.md` for the GitHub OAuth app, the secrets and the switch-over.

## Documentation for AI agents

Everything in this file, and the rest of the monorepo, is also packaged for agents as
`@kaihuman/docspack` (`packages/docspack`). From the repo root:

```sh
pnpm --filter @kaihuman/docspack build
pnpm --filter @kaihuman/docspack exec docspack preview "how do I capture a note"
```

## Mobile app

Build and ship the iOS app from Linux with EAS and TestFlight: see [mobile-testflight.md](mobile-testflight.md).
