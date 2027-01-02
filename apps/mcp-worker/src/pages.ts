/** The HTML pages of the sign-in: consent, repository choice and messages. */
import type { ConsentDescription } from '@cloudflare/workers-oauth-provider';
import type { Repo } from './github.js';

/** Client names and links come from whoever registered the client, so everything is escaped. */
const escapeHtml = (text: string): string =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const STYLE = `
:root { color-scheme: light dark; --bg: #f7f7f5; --fg: #1d1d1b; --muted: #5f5f5a; --card: #fff; --line: #c9c9c4; --accent: #1d4ed8; --accent-fg: #fff; }
@media (prefers-color-scheme: dark) { :root { --bg: #161615; --fg: #ededeb; --muted: #a3a39e; --card: #222220; --line: #4a4a46; --accent: #8fb0ff; --accent-fg: #0b1a3a; } }
* { box-sizing: border-box; }
body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 16px; background: var(--bg); color: var(--fg); font: 16px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
main { width: 100%; max-width: 32rem; background: var(--card); border-radius: 12px; padding: 24px; box-shadow: 0 1px 3px rgb(0 0 0 / 0.12); }
h1 { font-size: 1.25rem; margin: 0 0 8px; overflow-wrap: anywhere; }
p { margin: 0 0 16px; overflow-wrap: anywhere; }
label { display: block; font-weight: 600; margin-bottom: 4px; }
select { width: 100%; font: inherit; color: inherit; background: var(--bg); border: 1px solid var(--line); border-radius: 8px; padding: 10px; margin-bottom: 16px; }
button { font: inherit; font-weight: 600; border: 1px solid transparent; border-radius: 8px; padding: 10px 20px; margin-right: 8px; background: var(--accent); color: var(--accent-fg); cursor: pointer; }
button.quiet { background: none; color: inherit; border-color: var(--line); }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.small { font-size: 0.875rem; color: var(--muted); }
a { color: inherit; }
`;

function page(
  title: string,
  body: string,
  { status = 200, headers = new Headers(), script = '' } = {},
): Response {
  const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  headers.set('Referrer-Policy', 'no-referrer');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  // No form-action: browsers apply it to the redirects after a post as well, and those end at
  // whatever address the MCP client registered.
  headers.set(
    'Content-Security-Policy',
    `default-src 'none'; script-src ${script ? `'nonce-${nonce}'` : "'none'"}; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'`,
  );
  const scriptTag = script ? `\n<script nonce="${nonce}">${script}</script>` : '';
  return new Response(
    `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeHtml(title)}</title>
<style>${STYLE}</style>
</head>
<body>
<main>
<h1>${escapeHtml(title)}</h1>
${body}
</main>${scriptTag}
</body>
</html>
`,
    { status, headers },
  );
}

export const messagePage = (title: string, text: string, status = 200): Response =>
  page(title, `<p>${escapeHtml(text)}</p>`, { status });

export function consentPage(
  client: ConsentDescription,
  handle: string,
  headers: Headers,
): Response {
  const origin = client.clientDomain
    ? `Published by <strong>${escapeHtml(client.clientDomain)}</strong>.`
    : 'This app registered itself, so its name is not verified.';
  const local = client.redirectIsLoopback
    ? '<p><strong>This sends access to an app on your computer.</strong> Continue only if you just started connecting from it.</p>'
    : '';
  return page(
    `Connect ${client.clientName} to kaihuman?`,
    `<p>It will be able to read and change the widgets in one GitHub repository that you choose next. Every change is a commit, so you can undo it.</p>
<p>${origin} Access is sent to <strong>${escapeHtml(client.redirectHost)}</strong>.</p>
${local}<form method="post" action="/authorize">
<input type="hidden" name="handle" value="${escapeHtml(handle)}">
<button name="decision" value="approve">Continue with GitHub</button><button class="quiet" name="decision" value="deny">Cancel</button>
</form>`,
    { headers },
  );
}

export function repositoryPage(
  repos: readonly Repo[],
  state: string,
  installUrl: string | undefined,
  headers: Headers,
): Response {
  const options = repos.map(({ fullName }) => `<option>${escapeHtml(fullName)}</option>`).join('');
  return page(
    'Choose your kaihuman repository',
    `<p>The repository your console syncs to. The app can only change widgets there.</p>
<form method="post" action="/repository?state=${encodeURIComponent(state)}">
<label for="repo">Repository</label>
<select id="repo" name="repo" required>${options}</select>
<input type="hidden" id="tz" name="time_zone" value="UTC">
<button>Connect</button>
</form>
${installUrl ? `<p class="small" style="margin-top:16px">Not listed? <a href="${escapeHtml(installUrl)}">Give kaihuman access to it on GitHub</a>, then connect again.</p>` : ''}`,
    {
      headers,
      // Decides what "today" means for this connection; without scripts it stays UTC.
      script:
        "document.getElementById('tz').value = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';",
    },
  );
}

export const noRepositoryPage = (installUrl: string | undefined, headers: Headers): Response =>
  page(
    'No repository to connect',
    installUrl
      ? `<p>kaihuman cannot reach any of your repositories yet. <a href="${escapeHtml(installUrl)}">Give it access on GitHub</a>, then connect again from your app.</p>`
      : '<p>Your GitHub account has no repository you can write to. Set up sync in the kaihuman console first.</p>',
    { status: 403, headers },
  );
