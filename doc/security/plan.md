# Security plan — round 3 of 3 (final evaluation and implementation plan)

Date: 2026-12-06. Inputs: `round1.md`, `round2.md`, a third read of the auth, crypto, sink and CI code, and read-only checks of what is deployed.

**How to use this file.** Section 1 says what round 3 changed in the round-2 designs and why. Section 2 is the task list for implementation agents. Section 3 is what only the owner can do. Section 4 is what we leave out.

**Limits of round 3.** Source reading plus four deployed-state checks (below). No exploit was run. Cloudflare zone settings (DNS records, HSTS, WAF and rate-limit rules) were **not** read; they are manual checks in section 3. Three GitHub behaviours the sign-in design depends on are documented but were not exercised; task B0 exercises them before any code is written.

## 1. Round-3 evaluation

### 1.1 Deployed state (checked, read-only)

| Check | Result | Consequence |
|---|---|---|
| `GET https://auth.kaihuman.com/login` | Redirects to GitHub with a client id that starts `Ov23`, `scope=repo`, cookie `kh_oauth_state` without `__Host-` | The client is a classic **OAuth App**. M3 holds: every token reaches all private repos. Tokens do not expire and there is no refresh token today, so `/refresh` and the mobile refresh code are unused in production, and N10 is moot. |
| `GET https://app.kaihuman.com/` headers | `nosniff` and `referrer-policy: strict-origin-when-cross-origin` only. No CSP, no `X-Frame-Options` | M1 confirmed on the live site. |
| Cloudflare Workers list | `kaihuman-auth` is deployed, `workers.dev` and previews are off. **`kaihuman-share` is not deployed.** | Half of N12 is already true in production (still pin it in config). Every share-worker fix can break compatibility freely: there are no users, links or rows to migrate. The share fixes gate the first deploy. |
| Cloudflare Pages project | One project serves the console on **four** hostnames: `app.kaihuman.com`, `app.lifosy.com`, `app-v2.lifosy.com`, `lifosy-console.pages.dev` | New finding R1 below. |

### 1.2 Round-2 designs that change

| Theme | Round-2 design | Round-3 verdict | Decision |
|---|---|---|---|
| B sign-in | Worker keeps tokens for 60 s under a one-time code in KV or a Durable Object | Overengineered. It adds a storage binding that holds live tokens. GitHub supports PKCE (S256) for OAuth Apps since 2025-07-14, so GitHub can do the binding. | **PKCE pass-through, stateless.** The worker forwards the challenge to GitHub, hands GitHub's own `code` to the client, and exchanges it only when the client presents the verifier. No new binding. Falls back to the round-2 design only if B0 fails. |
| B sign-in | "Keep the old redirect for `client=mobile` for one window" | Incomplete: an installed PWA can run an old cached console for a while too. | Legacy path is chosen by **absence of `code_challenge`** on `/login`, for web and mobile, and removed by task B5 after the owner's go. |
| B sign-in | Not covered: the console runs on four hostnames, the worker redirects to one | With PKCE, a sign-in started on a legacy hostname lands on `app.kaihuman.com` with no verifier and fails. | Owner redirects the legacy hostnames first (manual M-2). The client shows "sign in again" when a code arrives with no verifier. |
| B sign-in | Implement refresh on web or stop storing the refresh token (N10) | No refresh token exists with the deployed OAuth App. | Dropped. Revisit only with M3. |
| C CSP | Tight `connect-src` host list | Breaks the self-hosted share override and any user-configured endpoint. It buys little: `img-src https:` is needed for markdown images and is an equal exfiltration channel. | `connect-src 'self' https:`. The value of the policy is `script-src 'self'`, `object-src 'none'`, `base-uri 'none'`, `frame-ancestors 'none'`. |
| C CSP | Whole policy in Report-Only for one release | Leaves clickjacking open for a release for no reason. | Two headers: the directives that cannot break the app are enforced at once; `script-src`/`worker-src` ship Report-Only, then C2 enforces them after a browser check. |
| D N1 extension bridge | Extension messaging with an id check | Overstated finding. Any extension with host access to the console, and any script in the origin, can already read `localStorage['lifeos_gh_token']`. The DOM attribute crosses no boundary. `externally_connectable` does not exist in Firefox. | **N1 → Low, out of scope.** Revisit if the token ever leaves web storage. |
| D M5 saved passphrases | "Cannot be migrated silently" | Wrong: the old blobs are reversible, so they migrate on load. | Wrap with a non-extractable WebCrypto key; migrate silently (task F1). Honest limit: this stops an offline copy of localStorage, not a script running in the origin. |
| E share session | Verify the app id, then issue a signed short-lived session | Overengineered for a service with no users. | One call to GitHub's check-token endpoint replaces `GET /user`. It proves the token is ours and returns the user. No session layer. |
| E share migration | Nullable column, accept both credentials for a window | Not needed: nothing is deployed. | Change the schema and auth in place. |
| F file format | Bind the file path as AAD, or a random file id in the header | Path AAD breaks rename. A random id in the header moves with the file, so it prevents nothing. Swap and rollback need repo write access; rollback cannot be stopped in git at all. | **No AAD.** Keep: version header, 600k iterations, NFC, old format still read. |
| F rollout | Readers one release ahead in console, mobile and CLI | The CLI has no `.enc` code. | Two clients only: console and mobile. |
| G Android | Keystore wrap, `allowBackup`, App Links | Android has never been compiled or shipped (`mobile-build.yml:4`; `eas.json` submits iOS only). | Android tasks stay in the plan as a gate before the first Android release, not as live fixes. |

### 1.3 Round-2 designs that hold

Theme A (text-only RSS description, branded `SafeUrl`, feed cap), the theme G link gate, and theme H as designed. L9 (non-blocking event write) and L8 (atomic quota) hold.

### 1.4 New in round 3

| ID | Sev | Finding | Where | Fix |
|---|---|---|---|---|
| R1 | Medium | The console is served on four origins. Each has its own token store and none has a CSP. The two `lifosy` hostnames and `pages.dev` are origins nobody watches; Pages preview deployments add more. | Cloudflare Pages project `lifosy-console` | Redirect legacy hostnames to `app.kaihuman.com` (M-2); `_headers` covers all of them (C1). |
| R2 | Low | `javascript:` bookmark URLs reach `href` unchecked — same class as L1/N3. | `packages/ui/.../BookmarksWidget.tsx:309,338` | Task A2. |
| R3 | Low | Console side of N2 confirmed: `state: state \|\| ''`, default port 3000, no click. CLI and desktop palette already send and verify a 128-bit state (`apps/cli/src/auth.rs:113,214`; `console_login.rs:47-74`), so enforcing `state` breaks no shipped client. | `apps/console/src/pages/AuthCli.tsx:32,41` | Task D1. |
| R4 | Info | `scope=repo` on a classic OAuth App is confirmed, so M3 is unconditional. GitHub says new OAuth Apps created from 2027-01-05 only issue expiring tokens; ours is older and is not affected. | `apps/auth-worker/src/index.ts:55` | Owner decision M-9. |
| R5 | Info | The production console build points at `https://docs.kaihuman.com`, which serves no worker. If a DNS record for that name exists and points anywhere else, share requests carry the GitHub token there. | `apps/console/.env.prod:2` | Manual check M-1. |

Sweep results with no finding: no `eval`, `new Function`, `document.write` or `insertAdjacentHTML`; the only raw-HTML sink fed by outside data is H1; `WikiView` uses highlight.js output (escaped); `DocumentPage` iframe is sandboxed without scripts; kanban URL regexes are http(s)-only; markdown links go through react-markdown's URL filter; no `pull_request_target`, no secrets in PR workflows, no event interpolation in `run:`; `kb-mcp` uses stdio, so the MCP SDK HTTP advisories (N8) do not apply at runtime.

## 2. Tasks

Rules for every task:

- Follow `CLAUDE.md`: zero Biome warnings, zero type errors, `pnpm -r test` green; ESM with `.js` extensions and `node:` imports; devDependencies only in the root `package.json`; no unrelated refactors.
- Write the regression test first and see it fail on the current code. Never skip or delete a test.
- One dated entry at the top of `doc/progress.md` per pull request.
- A pull request that touches `apps/console`, `packages/config`, `packages/core`, `packages/formats` or `packages/ui` runs `pnpm --filter @kaihuman/app-console version:bump` and commits `version.json` and `src/version.ts`. Marked **bump** below.
- No real secret values in code, tests, fixtures or docs. Test tokens are obviously fake strings.
- Tasks in one group touch disjoint files and can run in parallel. One pull request per task unless noted.

Dependency overview:

```
Phase 1 (parallel):  A1  A2  B0→B1→B2  C1  D1  H1
                               └→B3 (after B1)
Phase 2 (parallel):  C2 (after C1 live)  E1  E2  E3  G1  G2  H2  H3  B4 (after B1)
Phase 3:             F1   F2→F3   G3   B5 (owner go)   E4 (after E1–E3)
```

### Phase 1 — highs and what limits them

#### A1 — RSS description is text, never markup (H1) · sonnet · **bump**
- **Files:** `packages/formats/src/rss.ts`, `packages/formats/src/rss.test.ts`, `packages/ui/src/LifeOS/Organisms/Widgets/RssWidget.tsx`, new `packages/ui/src/LifeOS/Organisms/Widgets/RssWidget.test.tsx` (or the existing widget test location in `apps/console/src`), `packages/ui/src/LifeOS/Organisms/Widgets/RssLogic.ts`.
- **Change:**
  1. `parseFeedXml` returns `description` as plain text: after `decodeText`, remove tags with a linear scan (not a lazy regex), decode entities once more, collapse whitespace, cap at 500 characters. The result must contain no `<`.
  2. `RssWidget.tsx:275-280`: render `{item.description}` as a text child. Delete `dangerouslySetInnerHTML` and its `biome-ignore`.
  3. `RssLogic.ts`: reject a response body over 2 MB before parsing. Replace the lazy `[\s\S]*?` item scan in `parseFeedXml` with an `indexOf`-based scan so unclosed `<item>` input is linear (L13).
- **Tests (fail today):** entity-encoded `&lt;img src=x onerror=alert(1)&gt;`, the same in CDATA, and an Atom `<summary>` each give a description with no `<`. `RssWidget` in FOCUS mode with that feed: `container.querySelector('img')` is null and no element has an `onerror` attribute. `parseFeedXml('<item>'.repeat(50_000))` returns in under 1 s. A 2 MB + 1 byte body is rejected.
- **Accept:** `grep -rn dangerouslySetInnerHTML packages/ui/src apps/console/src` shows only `WikiView.tsx`.

#### A2 — One `SafeUrl` for every outside link (L1, N3, R2) · sonnet · **bump**
- **Files:** new `packages/formats/src/safe-url.ts` + test, `packages/formats/src/index.ts`, `rss.ts`, `read-later.ts` + test, `packages/ui/.../RssWidget.tsx`, `ReadItLaterWidget.tsx`, `BookmarksWidget.tsx`, `TravelWidget.tsx` (re-export the existing `safeHref` from the new module; delete the duplicate), `apps/mobile/src/components/widgets/travel-tile.ts`.
- **Change:** `type SafeUrl = string & { readonly __brand: 'SafeUrl' }`; `toSafeUrl(value: string): SafeUrl | null` accepts only `http:` and `https:` after `new URL()` parsing. `RssItem.link`/`comments` and the read-it-later `url` become `SafeUrl | null`; an item with no safe link renders its title as text. `parseReadItLater` keeps the entry and nulls the link (do not drop user data), and logs a count. Bookmarks: check at render with `toSafeUrl`.
- **Depends on:** nothing, but touches `rss.ts` and `RssWidget.tsx` like A1 — run A2 after A1 merges, or give both to one agent.
- **Tests (fail today):** `toSafeUrl` rejects `javascript:alert(1)`, `JaVaScRiPt:…`, `data:text/html,…`, `vbscript:`, a leading-whitespace and a tab-split scheme; accepts `https://a.example/x`. Feed with `<link>javascript:alert(1)</link>` → rendered item has no `<a href^="javascript">`. Same for a read-it-later file and a bookmark.
- **Accept:** passing a plain `string` to those `href`s is a type error.

#### B0 — Prove GitHub enforces PKCE for our app (gate for B1) · owner or opus, 15 minutes
- **Why:** the docs say `code_verifier` is required when a challenge was sent; they do not say in words that a wrong one is rejected, nor that the code is single-use.
- **Change:** none. With a throwaway OAuth App (never the production secret in a transcript): authorize with `code_challenge` + `code_challenge_method=S256`; then exchange the code (a) with no verifier, (b) with a wrong verifier, (c) with the right verifier, (d) the same code again.
- **Accept:** (a), (b) and (d) fail, (c) succeeds. Record the result in this file. **If (a) or (b) succeeds**, B1 switches to the round-2 design (60 s one-time code in KV, hash-checked by the worker); everything else in B stays the same.

#### B1 — Auth-worker: PKCE pass-through and `/token` (H2, M2, N12, N13) · opus
- **Files:** `apps/auth-worker/src/index.ts`, `index.test.ts`, `wrangler.jsonc`, `README.md`.
- **Change:**
  1. `/login`: read `code_challenge`. Accept only `^[A-Za-z0-9_-]{43}$`. When present, add `code_challenge` and `code_challenge_method=S256` to the GitHub authorize URL and mark the state (`:pkce` suffix, next to the existing `:mobile`). When absent: legacy flow, unchanged.
  2. `/callback`, state marked `:pkce`: check state against the cookie as today, then redirect to the app (`APP_URL`, or `kaihuman://auth/callback` for mobile) with **`?code=<GitHub code>` only**. Do not call GitHub. The redirect must never contain `access_token`.
  3. New `POST /token` with JSON `{ "code": string, "code_verifier": string }` (verifier `^[A-Za-z0-9._~-]{43,128}$`, code ≤ 64 chars). Exchange at GitHub with client id, client secret, code, `code_verifier` and the constant redirect URI. Return `tokenFields(body)` as JSON with `no-store`. GitHub error → 400 with a fixed message.
  4. CORS for `/token` only: `Access-Control-Allow-Origin` equal to the origin of `APP_URL` when the request `Origin` matches exactly; answer `OPTIONS`. No credentials. Native clients send no `Origin` and need no CORS.
  5. `redirect_uri` is a constant from a new var `PUBLIC_ORIGIN` (`https://auth.kaihuman.com`; `http://localhost:8787` in dev), not `url.origin`.
  6. Cookie `__Host-kh_oauth_state` with `Path=/`. Read only the new name. A login that is in flight during the deploy fails once and the user retries; state lives 10 minutes.
  7. Every response: `X-Content-Type-Options: nosniff`. `POST` bodies over 4 KB (by `Content-Length`, and by reading at most 4 KB) → 413. Error text is fixed; do not echo GitHub's `error` string.
  8. `wrangler.jsonc`: `"workers_dev": false`, `"preview_urls": false`.
- **Tests (fail today, vitest with a fake `fetch`):** `/login?code_challenge=…` → `Location` has `code_challenge` and `S256`. `/callback` with a `:pkce` state → `Location` has `code=` and neither `access_token` nor `refresh_token`, and the fake GitHub received zero calls. `/token` forwards `code_verifier`; GitHub error → 400; missing or malformed fields → 400; 5 KB body → 413; `Origin: https://evil.example` → no ACAO header; `Origin` = app origin → ACAO set. Cookie name starts `__Host-`. `redirect_uri` is the constant even when the request host differs. Legacy `/login` without a challenge still ends in an `access_token` redirect (compat test, deleted by B5).
- **Accept:** worker tests green; `pnpm --filter ./apps/auth-worker run check-types` clean. **Deploy before B2/B3 release** — the worker serves old and new clients at once.

#### B2 — Core + console: start PKCE, accept only a bound code (H2 web) · opus · **bump**
- **Files:** `packages/core/src/stores/auth.store.ts`, new `packages/core/src/stores/pkce.ts` + test, the auth store test file, `apps/console/src/App.tsx` (callback call site, only if needed).
- **Depends on:** B1 deployed.
- **Change:**
  1. `pkce.ts`: `createVerifier()` (32 random bytes, base64url) and `challengeOf(verifier)` (SHA-256, base64url) with WebCrypto.
  2. `login()` becomes async: create a verifier, store it in `sessionStorage` under `kh_pkce_verifier`, navigate to `VITE_GH_LOGIN?code_challenge=…`.
  3. `handleCallback()`: if the URL has `access_token` → remove the parameters with `replaceState` and return false; **never** call `setSession` from URL tokens. If it has `code`: read and delete the verifier first; with no verifier, strip the URL, set a `signInError` signal ("Sign-in did not start in this tab. Sign in again.") and return false; with a verifier, strip the URL, `POST` to the worker's `/token` (derive the URL from `VITE_GH_LOGIN` by replacing the path), and call `setSession` on 200. An existing session is replaced only after a successful redeem.
  4. `handleCallbackUrl(url, verifier)` for native: same rules, verifier passed in by the caller.
  5. Remove the token-prefix debug log (`auth.store.ts:270`).
- **Tests (fail today):** signed in as A, no pending login, URL `?access_token=evil` → returns false, token still A, query stripped. `?code=x` with no verifier → false, no `fetch`. `?code=x` with a verifier → exactly one `POST /token` carrying that verifier; the session is set from the response; the verifier is deleted; a second call makes no request. `/token` answering 400 → the old session stays.
- **Accept:** `grep -n "params.get('access_token')" packages/core/src` returns nothing outside the rejection branch.

#### B3 — Mobile: PKCE and a closed link surface (H2 mobile, M9, N4, N5, L5) · opus
- **Files:** `apps/mobile/src/screens/login-screen.ts` + test, `apps/mobile/app/login.tsx`, `apps/mobile/app/auth/callback.tsx`, `apps/mobile/src/runtime/pending-url.ts` + test, new `apps/mobile/app/+native-intent.ts` + test, `apps/mobile/src/navigation/routes.ts` + test, `apps/mobile/app/quick-entry.tsx`, `apps/mobile/src/views/quick-entry-view.tsx`.
- **Depends on:** B1 deployed, B2 merged (core API).
- **Change:**
  1. `LoginScreenController` holds the verifier in memory. `buildLoginUrl()` adds `client=mobile&code_challenge=…`. `handleAuthResult` passes the result URL and the verifier to `authStore.handleCallbackUrl`. With no pending verifier every `auth/callback` URL is ignored.
  2. `handleUrl` gets a `source: 'link' | 'pending'` argument. It never routes `auth-callback` itself (only the login controller consumes it). `demo` is accepted only when `authStore.token.value` is null. `pending` rejects `auth-callback` and `demo` outright.
  3. `+native-intent.ts` `redirectSystemPath({ path })`: return `routeToHref(parseDeepLink(path))` or `'/'`. No external URL reaches an expo-router file directly.
  4. Quick-entry: `path` from a link must match the capture-target allowlist already used by `parseDeepLink` (no leading `.`, no `..`, known folders and extensions); otherwise fall back to the default target. The sheet shows the target path above the Add button.
- **Tests (fail today):** `handleUrl('kaihuman://auth/callback?access_token=evil', nav, 'link')` with no login started → `setSession` not called, no navigation. Same URL with `?code=x` and no verifier → nothing. `kaihuman://demo` while signed in → session unchanged. `handlePendingUrl` with an auth-callback or demo URL → ignored. `redirectSystemPath({ path: 'kaihuman://quick-entry?path=.github/workflows/x.yml' })` → `'/'` or a quick-entry href without that path.
- **Accept:** mobile tests green. iOS build installed over the previous build stays signed in (stored token untouched).

#### C1 — Console security headers (M1, R1) · sonnet · **bump**
- **Files:** new `apps/console/public/_headers`, `apps/console/index.html`, new `apps/console/public/apple-icon.js` (the moved inline script), new `apps/console/src/security-headers.test.ts`.
- **Change:**
  1. Move the inline script at `index.html:13-23` to `/apple-icon.js`, loaded with `<script src>`. No inline script body stays in `index.html`.
  2. `_headers`, rule `/*`:
     - `Content-Security-Policy: default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self' http://localhost:*; img-src 'self' data: blob: https:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'self' https:; frame-src 'self' blob:; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:`
     - `Content-Security-Policy-Report-Only: script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'`
     - `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`, `Cross-Origin-Opener-Policy: same-origin`
     The enforced `script-src` is loose on purpose for this release; C2 tightens it. Check which `Permissions-Policy` features the console really uses before listing them as denied.
- **Tests (fail today):** read `public/_headers`: has `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'none'`; the Report-Only `script-src` has no `'unsafe-inline'` and no `https:`. `index.html` has no `<script>` with a body.
- **Accept:** `pnpm --filter @kaihuman/app-console build` puts `_headers` in `dist/`. With `vite preview` and Playwright in demo mode (dashboard, wiki page, document preview, RSS widget, board): zero enforced-CSP violations in the console; list every Report-Only violation in the pull request for C2.
- **Note:** the service worker precaches `index.html`; a client gets the new headers after its service worker updates (`autoUpdate`, next visit). No action needed.

#### D1 — CLI hand-off needs a click and a state (N2, R3) · sonnet · **bump**
- **Files:** `apps/console/src/pages/AuthCli.tsx`, `apps/console/src/lib/cli-callback.ts`, new tests `apps/console/src/auth-cli.test.tsx`, `cli-callback.test.ts`.
- **Change:** no default port: missing or invalid `port` → error view. `state` must match `^[A-Za-z0-9_-]{16,128}$`; otherwise error view "Update the kaihuman CLI". Check the exact state alphabet the CLI and the palette generate (`apps/cli/src/auth.rs:113`, `console_login.rs:47`) and match it. Replace the automatic submit with a view: "A program on this computer (port N) asks to sign in as @login" and one button; `submitCliCallback` runs only from that click.
- **Tests (fail today):** render with `?port=3000&state=<valid>` while signed in → no `<form>` in the document until the button is clicked. Empty `state` → error, no form after any interaction. No `port` → error.
- **Accept:** `kaihuman login` from the current CLI release completes with one extra click.

#### H1 — Deploy pipeline holds the Cloudflare token safely (L15, N19, L14) · haiku
- **Files:** `.github/workflows/template-deploy-to-cloudflare.yaml`, `deploy-auth-worker.yml`, `deploy-landing.yml`, `deploy-magic-life-os.yaml`, `release-binaries.yml`, `release-extension.yml`.
- **Change:** replace `npm i -g wrangler@…` + `wrangler pages deploy` with `pnpm exec wrangler pages deploy` (wrangler is in the lockfile). SHA-pin `actions/checkout` and `actions/setup-node` in every job that references `secrets.` (keep the `# vN` comment; take the SHA from the tag, verify it). `persist-credentials: false` on those checkouts. Deploy jobs: `environment: production` and `if: github.ref == 'refs/heads/main'`. Release workflows: move `contents: write` from workflow level to the one job that publishes.
- **Depends on:** owner action M-4 **before merge**, or deploys fail for lack of environment secrets.
- **Tests:** covered by H2's lint. **Accept:** a `workflow_dispatch` from a non-main branch is skipped; the next push to main deploys.

### Phase 2 — mediums

#### C2 — Enforce the strict script policy · sonnet · **bump**
- **Depends on:** C1 live for one release and M-6 (owner checked the browser console).
- **Files:** `apps/console/public/_headers`, `security-headers.test.ts`.
- **Change:** enforced CSP gets `script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'` (plus only what the C1 report proved necessary, each with a comment). Remove the Report-Only header.
- **Tests:** enforced `script-src` has no `'unsafe-inline'`, no `blob:`, no `https:`. **Accept:** Playwright pass from C1 with zero violations.

#### E1 — Share-worker identity: only tokens issued to our app (M11, N9) · opus
- **Files:** `apps/share-worker/src/auth.ts`, `auth.test.ts`, `env.ts`, `wrangler.jsonc`, `README.md`.
- **Change:** before any network call, require the bearer to match `^gh[ou]_[A-Za-z0-9_]{20,255}$`; otherwise 401 with zero outbound requests. Replace `GET /user` with `POST https://api.github.com/applications/{GITHUB_CLIENT_ID}/token`, Basic auth with client id and secret, body `{ "access_token": token }`. 200 → `body.user.id`; 404 or 422 → rejected (cache as today); other statuses → 502. New secrets `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` in `Env`. Drop the positive cache to 60 s so a revoked token dies quickly. Document: personal access tokens (mobile "sign in with token") cannot use sharing.
- **Tests (fail today):** `Bearer abc` → 401 and the fake `fetch` was never called. Fake GitHub answers 404 (token of another app) → 401. 200 with `user.id` → that id. The request carries `Authorization: Basic …` and never sends the user token in a header.
- **Accept:** worker tests green.

#### E2 — Share-worker availability: public path cannot be starved (L9, L8, N16) · sonnet
- **Files:** `apps/share-worker/src/download.ts` + test, `files.ts` + test, `db.ts`, `index.ts`, `env.ts`, new migration in `migrations/`, `wrangler.jsonc` (cron trigger).
- **Change:**
  1. `downloadBlob`: write the event with `ctx.waitUntil(insertEvent(...).catch(() => {}))`; never await it before the stream. Pass `ctx` through `Deps`.
  2. Upload: reserve first with one statement — `INSERT INTO files (…) SELECT … WHERE (SELECT COALESCE(SUM(bytes),0) FROM files WHERE user_id=?1 AND revoked_at IS NULL AND <not expired>) + ?2 <= ?3 AND (SELECT COUNT(*) FROM files WHERE user_id=?1 AND created_at > ?4) < ?5`. `meta.changes === 0` → run the two reads to pick 413 or 429. Then `FILES.put`; on failure delete the row. Add a `pending` flag (migration) cleared after the put; `findFile` ignores pending rows.
  3. `scheduled()` handler, daily: delete R2 objects and rows that are expired, revoked for more than 30 days, or pending for more than 1 hour. Expired rows no longer count toward quota (the `SUM` above).
- **Tests (fail today):** `insertEvent` rejects → `/d/<token>/blob` is 200 with the full body. 100 concurrent uploads at a limit of 30 with a fake D1 that adds latency → at most 30 accepted. Quota twin: total accepted bytes ≤ quota. Sweep with a fake clock deletes the expired object and row and keeps the live one.
- **Accept:** worker tests green; no existing test deleted.

#### E3 — Share landing page does not vouch for the sender (N7, N15) · sonnet
- **Files:** `apps/share-worker/src/landing.ts` + test, `files.ts`, `db.ts`, migration (column `github_login TEXT NOT NULL`), `auth.ts` (return `login` with `id`), console consent text in `apps/console/src/pages/SharedPage.tsx` (**bump** if touched).
- **Depends on:** E1 (login comes from the check-token response).
- **Change:** landing page headline names the verified GitHub login ("@login shared a file with you"); the sender-supplied business name is shown below, labelled "Name given by the sender — not verified". Add the abuse contact with the share token prefilled. Consent text: replace "the server cannot read your files" with wording that says the files are encrypted in the browser and the key is not sent to the server.
- **Tests (fail today):** page HTML contains the login and the "not verified" label; a business name of `<script>` is escaped (existing test stays).

#### E4 — First deploy of the share-worker · owner + haiku
- **Depends on:** E1, E2, E3, M-1, M-7.
- **Files:** new `.github/workflows/deploy-share-worker.yml` (copy of `deploy-auth-worker.yml` after H1), `apps/share-worker/wrangler.jsonc` (`"workers_dev": false`, `"preview_urls": false`, real D1 id).
- **Accept:** `GET https://docs.kaihuman.com/api/files` without a token → 401; landing page of an unknown token → 404 with the CSP header.

#### G1 — iOS data at rest (M4 iOS, N6, M8, L7, N20) · sonnet
- **Files:** `apps/mobile/modules/kaihuman-shared/ios/KaihumanSharedModule.swift`, `apps/mobile/targets/ios-widget/SharedTodoStore.swift`, `apps/mobile/src/sync/expo-cache-fs.ts` + test, `apps/mobile/src/runtime/secure-options.ts` + test, `apps/mobile/src/adapters/widget-bridge.ts`.
- **Change:** token for the widget lives in the shared Keychain access group only; delete the UserDefaults write and read, and remove the old key on first launch. Repo cache moves from Documents to Application Support with the exclude-from-backup flag and `completeUntilFirstUserAuthentication`; on first launch delete the old directory (the app re-syncs). `writeSharedFile` takes a fixed set of names; anything else throws. Keychain accessibility `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`. Percent-encode repo and path in the widget's GitHub URL.
- **Tests:** JS: cache root is not under `documentDirectory`; `secure-options` returns the device-only constant; `writeSharedFile('../x')` and `('github-token')` reject at the JS bridge. Native behaviour: manual check on a device (widget still commits a todo after an update).
- **Migration:** the widget is signed out until the app is opened once after the update. Say so in the release notes.

#### G2 — Android release gate (M4 Android, L4, H2b) · sonnet
- **Files:** `apps/mobile/plugins/with-kaihuman-widgets.ts` + test, `apps/mobile/modules/kaihuman-shared/android/…/KaihumanSharedModule.kt`, `apps/mobile/targets/android-widget/TodoCommit.kt`, `apps/mobile/app.json`.
- **Change:** config plugin sets `android:allowBackup="false"` and data-extraction rules that exclude everything. Widget token: AES-GCM with a key in Android Keystore, ciphertext in SharedPreferences; no plaintext fallback. `name` argument of the shared-file call is an allowlist.
- **Tests (fail today):** plugin test: the manifest produced from a fixture has `allowBackup="false"`.
- **Accept:** required before the first Android build that leaves CI. Scheme hijack (H2b) is closed by B3; App Links stay optional.

#### H2 — Workflow lint as a test (theme H) · haiku
- **Files:** new `.github/scripts/lint-workflows.mjs`, new `.github/scripts/lint-workflows.test.mjs` (or a vitest file in an existing package — follow where `.github/scripts` tests live today), `ci.yml` (one step).
- **Depends on:** H1.
- **Change:** script fails on: a `uses:` without a 40-hex SHA in a job that references `secrets.`; `npm i -g` or `npm install -g`; workflow-level `contents: write`; a job that references `secrets.CF_API_TOKEN` without `environment:`; `pull_request_target`.
- **Tests:** fixtures for each rule fail; the repository's own workflows pass (fails today until H1 lands).

#### H3 — Dependency watch (N8, I4) · haiku
- **Files:** new `.github/dependabot.yml` (npm weekly, github-actions weekly, cargo weekly; grouped minor/patch), new `.github/workflows/audit.yml` (weekly schedule + dispatch: `pnpm audit --prod --audit-level high`, `cargo audit` for `apps/cli`; `permissions: contents: read`; no secrets), `pnpm-workspace.yaml` (remove stale `minimumReleaseAgeExclude` entries after confirming each excluded version is older than the gate), `package.json`/lockfile for the astro and `@modelcontextprotocol/sdk` bumps.
- **Accept:** `pnpm audit --prod --audit-level high` exits 0 for packages that ship or build in CI, or each remaining advisory has a one-line reason in the pull request. `pnpm run build` and `pnpm -r test` green after the bumps.

#### B4 — Sign-out revokes the token (N11) · sonnet · **bump**
- **Depends on:** B1.
- **Files:** `apps/auth-worker/src/index.ts` + test, `packages/core/src/stores/auth.store.ts` + test.
- **Change:** worker `POST /logout { "access_token" }` → `DELETE /applications/{client_id}/token` with Basic auth; always answer 204; same body cap and CORS as `/token`. `logout()` fires it with `keepalive: true` before clearing local state; a failure never blocks sign-out. Skip in demo mode and for tokens that are not `gho_`/`ghu_` (a personal access token is the user's to revoke).
- **Tests (fail today):** worker: `/logout` calls the DELETE endpoint with the token in the body; GitHub 404 still gives 204. Core: `logout()` makes one request and clears the session when `fetch` rejects.

### Phase 3 — format and clean-up

#### F1 — Saved passphrases behind a non-extractable key (M5) · sonnet · **bump**
- **Files:** `packages/core/src/stores/password.store.ts`, `apps/console/src/password-store.test.ts`.
- **Change:** generate one AES-GCM key with `extractable: false`, keep the `CryptoKey` in IndexedDB (`auth` store, record `pw-wrap-key`). Saved entries are `v2:<iv>:<ciphertext>`. On load, decode old djb2 entries, re-save them as v2, delete the old blob. If IndexedDB or WebCrypto is missing, do not persist (session memory only). Settings text says what this protects against and what it does not.
- **Tests (fail today):** after `savePassword`, the stored string does not decode with the old `deobfuscate` routine and does not contain the passphrase. An old-format fixture loads and is rewritten as v2. With no key record, stored v2 blobs are dropped without throwing.

#### F2 — File encryption v2: readers (M7, N21) · opus · **bump**
- **Files:** `packages/core/src/utils/crypto.ts` + test, `apps/mobile/src/runtime/crypto-polyfill.ts` + test.
- **Change:** `decrypt` accepts, besides today's format, `kh2:<kdf>:<iterations>:<salt hex>:<iv hex>:<ciphertext hex>` (base64-wrapped like today), with `kdf = pbkdf2-sha256` and iterations between 100 000 and 5 000 000 (reject outside, to bound work on hostile files). Passphrase is NFC-normalised; on failure retry once with the raw string (old files written from a decomposed keyboard). `encrypt` is unchanged in this task. Measure the pure-JS polyfill at 600k iterations on a real phone; if it takes more than 2 s, add a native PBKDF2 call before F3.
- **Tests:** a checked-in fixture in today's format decrypts (guards against lockout). A `kh2` fixture decrypts. Iterations of 10 and of 10^9 are rejected without running the KDF. NFC and NFD forms of one passphrase open the same `kh2` file.
- **Accept:** shipped in console **and** in a released mobile build before F3 merges.

#### F3 — File encryption v2: writers · opus · **bump**
- **Depends on:** F2 released on web and mobile (owner confirms, M-8).
- **Change:** `encrypt` writes `kh2` with 600 000 iterations. No bulk re-encryption: a file moves to v2 the next time it is saved.
- **Tests:** round trip; output starts with the `kh2` header after base64 decoding; the old-format fixture still decrypts.

#### G3 — Small mobile privacy items (L6, M8) · haiku
- Setting "Hide todo text in notifications" (default off) in `apps/mobile/src/notifications/scheduler.ts` + test; file-protection attribute on widget and Spotlight files in the Swift module.

#### B5 — Remove the legacy token redirect (M2 closed for good) · sonnet
- **Depends on:** owner go (M-5): the PKCE mobile build is the minimum installed build and the console has been live with B2 for two weeks.
- **Files:** `apps/auth-worker/src/index.ts` + test.
- **Change:** `/login` without a valid `code_challenge` → 400 "Update kaihuman". Delete the exchange inside `/callback` and the legacy compat test. Delete `/refresh` only if M3 is not planned.
- **Tests:** no code path can put `access_token` in a `Location` header (assert over all routes).

## 3. Manual actions for the owner

These cannot be done from code. Order matters where noted.

| # | When | Action |
|---|---|---|
| M-1 | Now | **Cloudflare DNS (not checked in this review).** In zone `kaihuman.com` and zone `lifosy.com`, list every record. `docs.kaihuman.com` must either not exist or point at our own worker; delete any record that points at a service we no longer run (subdomain-takeover check). The production console sends the GitHub token to `docs.kaihuman.com`. |
| M-2 | Before B2 goes live | **One console origin.** Add redirect rules (301, keep path) from `app.lifosy.com` and `app-v2.lifosy.com` to `app.kaihuman.com`, or remove those custom domains from Pages project `lifosy-console`. Restrict `lifosy-console.pages.dev` and preview deployments with Cloudflare Access, or turn previews off. Warn first: data not yet synced on an old hostname stays in that browser's storage — open the old hostname and sync before the redirect. |
| M-3 | Now | **Cloudflare zone settings (not checked).** Always Use HTTPS on; HSTS on with at least 6 months and include-subdomains once every subdomain serves HTTPS; minimum TLS 1.2. |
| M-4 | Before H1 merges | **GitHub.** Create environment `production`: deployment branches = `main` only; move `CF_API_TOKEN` and `CF_ACCOUNT_ID` from repository secrets into it. Branch protection on `main`: pull request required, CI required, no force push. Check that the Cloudflare API token is scoped to this account with only Workers Scripts, Pages, D1 and R2 edit — not a global key; if it is broader, create a narrow one and delete the old one. |
| M-5 | After B3 ships | Give the go for B5 when the PKCE mobile build is the oldest build still in use (expire older TestFlight builds). |
| M-6 | One release after C1 | Open the live console, use the main screens, read the browser console for "Report-Only" CSP messages, pass them to C2. |
| M-7 | Before E4 | `wrangler d1 create kaihuman-share`, put the id in `wrangler.jsonc`, apply migrations; `wrangler secret put GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` on `kaihuman-share`. Add Cloudflare rate-limit rules: `auth.kaihuman.com` `/token`, `/refresh`, `/logout` — 20 per minute per IP; `docs.kaihuman.com` `/api/*` — 60 per minute per IP; `/d/*/blob` — 120 per minute per IP. (The auth rules can go in now.) |
| M-8 | Before F3 | Confirm F2 is live on the console and in the released mobile build. |
| M-9 | Decision | **M3: `repo` scope.** The only real fix is a GitHub App with per-repository installation and Contents permission. Cost: every user signs in again and installs the app; tokens then expire after 8 hours, so the web console needs the refresh flow that mobile already has. Until then every token leak reaches all private repos. Recommended after phase 2; it needs its own plan. |
| M-10 | After B1 deploys | Run one real sign-in on web and on iOS. In the GitHub OAuth App settings confirm the callback URL is exactly `https://auth.kaihuman.com/callback`. |
| M-11 | Optional | **Secret rotation.** No secret was found in the repository, so nothing must be rotated. Rotating the OAuth client secret is still cheap hygiene: generate a new one in the GitHub OAuth App, `wrangler secret put GITHUB_CLIENT_SECRET` on `kaihuman-auth` (and on `kaihuman-share` after E4), then delete the old one. Existing user tokens keep working. |
| M-12 | With G1 | Release note: the iOS widget asks to open the app once after the update. |

## 4. Out of scope

| Item | Reason |
|---|---|
| N1 extension bridge redesign | The token is already readable from `localStorage` by anything that can read the DOM attribute. No boundary is crossed. Revisit if the token moves out of web storage. |
| M3 GitHub App migration | Owner decision with forced re-login (M-9). Needs its own plan. |
| N10 web refresh | No refresh token exists with the deployed OAuth App. Part of M3 if that happens. |
| M6 share-URL override hardening | A script that can write the override can read the token. The custom host is already named in the consent step. |
| M7 AAD / path binding, rollback protection | Breaks rename; a header id protects nothing; the attacker already needs repo write access. |
| M10 Origin check on `/refresh` | Does not stop a token holder and would break mobile. Rate limit instead (M-7). |
| L2, L3 (log line removed in B2), L10, L11, L12 | Lowered to info in round 2: no boundary crossed or no oracle. |
| N14 share key stored in the repo | By design, so the owner can reopen their own links. Document it in `doc/features.md` when the share service launches. |
| N15 server-delivered decrypt script | Inherent to a web landing page. Only the claim is reworded (E3). |
| N17, N18 parser shape checks | Local effect only, no code execution, no global pollution. Fold into normal maintenance. |
| I2 share metadata as AAD | The sender controls those fields anyway; E3 labels them unverified. |
| I3 attachment tab | Safe while the MIME allowlist excludes SVG and HTML; the existing test idea from round 2 can ride along with any change there. |
| N21 installer provenance, remote images in previews | Info level. Build provenance belongs with a release-process change, not this plan. |
| Android App Links / iOS universal links | PKCE (B3) removes the value of a hijacked callback. Links stay a nice-to-have. |
| `apps/browser-extension`, `desktop-palette`, `cli`, `kb-mcp`, landing pages | Outside the review scope. Only the facts needed for B, D1 and N8 were read. |
| Live exploit proofs (H1 in a browser, H2 on Android) | The regression tests in A1, B2 and B3 fail on the vulnerable code, which is the proof this plan relies on. |

## 5. Implementation status (2026-12-06)

| Task | Status | Note |
|---|---|---|
| A1, A2, B1, B2, B3, B4, C1, D1, E1, E2, E3, F1, F2, G1, G2, G3, H1, H2, H3 | Done, tests green | One commit per task on `claude/beautiful-pascal-13ykyu`. Swift and Kotlin are uncompiled here; the device checks in G1/G2 are manual. |
| E4 | Code done | Workflow and `wrangler.jsonc` flags. The D1 `database_id` is still a placeholder: owner step M-7. |
| B0 | **Not run** | Needs a throwaway GitHub OAuth App. B1 is only safe if GitHub rejects a missing, wrong or reused verifier; the auth-worker README says so. Run it before deploying B1. |
| C2 | Not started | Needs C1 live for one release and M-6. The C1 Playwright pass was not run, so no Report-Only violation list exists yet. |
| F3 | **Skipped** (written, then reverted in 7993280) | The writers would lock out clients without F2 (M-8), and 600k pure-JS PBKDF2 iterations are unmeasured on a phone (Node: ~800 ms). Re-apply `d81b85e` after F2 ships and a native PBKDF2 is in place if the phone needs more than 2 s. |
| B5 | Not started | Owner go (M-5) required. |
| B4 follow-up | Done | Mobile's sign-out call sites (bootstrap 401 recovery, onboarding, More) all go through `apps/mobile/src/runtime/sign-out.ts`, which passes the worker's `/logout` URL. Best effort: offline sign-out still succeeds. |
| F1 follow-up | Open | Settings text saying what the saved passphrase protects (`NewFileWizard.tsx`). Mobile passphrases are now memory-only (Keychain cannot hold a `CryptoKey`): accepted trade-off. |
| H3 | Partly | zod GHSA-mrhx-c7xc-m3w5 and lodash-es GHSA-r5fr-rjxr-66jc are fixed (core and kb-mcp on zod ^4.6.6; `overrides` in `pnpm-workspace.yaml` pull the transitive copies up). `pnpm audit --prod --audit-level high` still reports: sharp (landing, build time), kb-mcp body-parser and cross-spawn (stdio only), mobile dev tooling. The audit workflow fails until triaged. |
