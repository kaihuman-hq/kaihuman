# @kaihuman/auth-worker

A Cloudflare Worker that runs the GitHub sign-in for the kaihuman console. GitHub OAuth needs a
client secret to turn the one-time code into an access token, and the secret cannot live in the
browser. This worker holds the secret and does that one exchange.

The worker has no KV, D1, R2 or other storage binding, and it does not log a token. A token
exists only in the request that hands it to the client. The whole worker is
[`src/index.ts`](src/index.ts).

## Flow

The client starts the login with a PKCE challenge (RFC 7636, S256). The worker passes it to GitHub
and later passes GitHub's one-time code back to the client unchanged. Only the client that holds
the verifier can turn that code into a token, so a code that leaks from the redirect (another app
on the `kaihuman://` scheme, a crafted link, a log) is useless. The worker needs no storage for
this: GitHub keeps the challenge.

1. The client creates a random verifier, keeps it, and sends the browser to
   `GET /login?code_challenge=<base64url(SHA-256(verifier))>` (`VITE_GH_LOGIN`; add
   `client=mobile` for the native app).
2. The worker sets a short-lived state cookie and redirects to GitHub's authorize page with
   `scope=repo`, `redirect_uri=<PUBLIC_ORIGIN>/callback`, the challenge and
   `code_challenge_method=S256`. The state is marked `:pkce` (and `:mobile`).
3. GitHub redirects back to `GET /callback?code=…&state=…`. The worker checks the state against
   the cookie and redirects to `APP_URL/?code=…` (mobile: `kaihuman://auth/callback?code=…`). It
   does not call GitHub, and this redirect never carries a token.
4. The client sends `POST /token {"code": "…", "code_verifier": "…"}`. The worker exchanges code
   and verifier at GitHub and answers with the token fields as JSON (`Cache-Control: no-store`).

**Legacy flow** (clients that send no `code_challenge`; removed by task B5 in
`doc/security/plan.md`): at step 3 the worker exchanges the code itself and redirects to
`APP_URL/?access_token=…`. This is the only response that puts a token in a URL.

| Path | Result |
| --- | --- |
| `GET /login` | 302 to GitHub, sets the `__Host-kh_oauth_state` cookie (10 minutes); 400 for a malformed `code_challenge` (43 base64url characters) |
| `GET /callback` | PKCE: 302 to the app with `?code=…`. Legacy: 302 to `APP_URL/?access_token=…`, 502 if GitHub refuses the code. 400 for a missing code, a state mismatch or an error from GitHub |
| `POST /token` | `{"code", "code_verifier"}` → token fields as JSON; 400 for malformed input or a code/verifier GitHub refuses; 502 if GitHub is unavailable |
| `OPTIONS /token` | CORS preflight; only the origin of `APP_URL` is allowed (no credentials) |
| `POST /refresh` | `{"refresh_token"}` → new token pair as JSON; 401 if GitHub rejects the refresh token |
| anything else | 404 (405 for other methods) |

Every response has `X-Content-Type-Options: nosniff`. `POST` bodies over 4 KB get 413. Error
texts are fixed; the worker does not echo GitHub's error strings.

**Owner check (task B0 in `doc/security/plan.md`).** The PKCE design relies on GitHub rejecting
an exchange with a missing or wrong verifier, and a reused code, for codes issued with a
challenge. This has not been exercised against GitHub yet. Run B0 with a throwaway OAuth App
before relying on it.

## Configuration

| Name | Kind | Value |
| --- | --- | --- |
| `GITHUB_CLIENT_ID` | secret | Client ID of the GitHub OAuth app |
| `GITHUB_CLIENT_SECRET` | secret | Client secret of the GitHub OAuth app |
| `APP_URL` | var in `wrangler.jsonc` | Where the console runs: `https://app.kaihuman.com` |
| `PUBLIC_ORIGIN` | var in `wrangler.jsonc` | Where the worker runs: `https://auth.kaihuman.com`. `redirect_uri` is built from it, never from the request host |

The worker is served only at `auth.kaihuman.com` (`routes` in `wrangler.jsonc`; `workers_dev`
and `preview_urls` are off). To use another host, change the route and `PUBLIC_ORIGIN` there and
the callback URL of the OAuth app.

## Set up production

Prerequisites: a Cloudflare account with the `kaihuman.com` zone, `pnpm install` done at the repo
root.

1. **Create a GitHub OAuth app.** GitHub → Settings → Developer settings → OAuth Apps → New
   OAuth App (for the organization: Organization settings → Developer settings → OAuth Apps).
   - Homepage URL: `https://kaihuman.com`
   - Authorization callback URL: `https://auth.kaihuman.com/callback`

   Generate a client secret and keep the page open.
2. **Log in to Cloudflare:**

   ```sh
   cd apps/auth-worker
   pnpm exec wrangler login
   ```

3. **Store the credentials as secrets** (paste each value when asked):

   ```sh
   pnpm exec wrangler secret put GITHUB_CLIENT_ID
   pnpm exec wrangler secret put GITHUB_CLIENT_SECRET
   ```

   If the worker does not exist yet, wrangler offers to create it.
4. **Deploy:** pushes to `main` that touch `apps/auth-worker/**` deploy automatically
   (`.github/workflows/deploy-auth-worker.yml`, needs the `CF_API_TOKEN` and `CF_ACCOUNT_ID`
   repository secrets; the token needs the *Workers Scripts: Edit* and *Workers Routes: Edit*
   permissions). Run it by hand from the Actions tab (*Run workflow*) for any branch. For a
   local deploy:

   ```sh
   pnpm run deploy
   ```

   Cloudflare creates the DNS record and certificate for `auth.kaihuman.com`.
5. **Check it:** open `https://auth.kaihuman.com/login`. GitHub must show the new OAuth app and
   ask for repository access.
6. **Point the console at it:** set `VITE_GH_LOGIN=https://auth.kaihuman.com/login` in
   `apps/console/.env.prod` and deploy the console.

Users who signed in through the old service keep their token. Tokens from the old OAuth app stay
valid until the user revokes them in GitHub (Settings → Applications), so you can retire the old
service once the console uses this worker.

## Local development

1. Create a second GitHub OAuth app for development with the callback URL
   `http://localhost:8787/callback`.
2. Copy `.dev.vars.example` to `.dev.vars` and fill in that app's client ID and secret.
   `.dev.vars` is git-ignored. It also sets `APP_URL` and `PUBLIC_ORIGIN` to the local
   addresses.
3. Start the worker and the console:

   ```sh
   pnpm --filter @kaihuman/auth-worker dev           # http://localhost:8787
   echo 'VITE_GH_LOGIN=http://localhost:8787/login' > apps/console/.env.local
   pnpm dev:console                                   # http://localhost:4300
   ```

## Checks

```sh
pnpm --filter @kaihuman/auth-worker test
pnpm --filter @kaihuman/auth-worker check-types
pnpm --filter @kaihuman/auth-worker lint
```
