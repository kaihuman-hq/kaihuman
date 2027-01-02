/**
 * The sign-in: consent, GitHub, repository choice. The OAuth library keeps the pending request
 * between the steps, encrypted and bound to the browser by a cookie, so nothing that comes back
 * from a form or from GitHub is trusted except the single-use handle.
 */
import {
  AuthorizationError,
  authorizationErrorRedirect,
  CimdFetchError,
} from '@cloudflare/workers-oauth-provider';
import { isTimeZone } from './clock.js';
import type { Env, GithubTokens, Props } from './env.js';
import {
  callbackUrl,
  githubAuthorizeUrl,
  githubTokens,
  githubUserId,
  type Repo,
  writableRepos,
} from './github.js';
import { consentPage, messagePage, noRepositoryPage, repositoryPage } from './pages.js';

interface RepositoryStep {
  tokens: GithubTokens;
  userId: string;
  repos: Repo[];
}

const base64url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

const redirect = (location: string, headers = new Headers()): Response => {
  headers.set('Location', location);
  headers.set('Cache-Control', 'no-store');
  return new Response(null, { status: 302, headers });
};

async function showConsent(request: Request, env: Env): Promise<Response> {
  const oauth = env.OAUTH_PROVIDER;
  const wanted = await oauth.parseAuthRequest(request);
  const client = await oauth.describeConsent(wanted);
  const { handle, headers } = await oauth.beginConsent(wanted);
  return consentPage(client, handle, headers);
}

async function answerConsent(request: Request, env: Env): Promise<Response> {
  const oauth = env.OAUTH_PROVIDER;
  const form = await request.formData();
  const handle = String(form.get('handle') ?? '');
  if (form.get('decision') !== 'approve') {
    const denied = await oauth.denyConsent(request, handle);
    return redirect(denied.redirectTo, denied.headers);
  }
  const approved = await oauth.approveConsent(request, handle);
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const { state, headers } = await oauth.beginUpstream(approved.request, {
    data: { verifier },
    headers: approved.headers,
  });
  const challenge = base64url(new Uint8Array(digest));
  return redirect(githubAuthorizeUrl(env, env.PUBLIC_ORIGIN, state, challenge), headers);
}

async function githubCallback(request: Request, env: Env): Promise<Response> {
  const oauth = env.OAUTH_PROVIDER;
  const params = new URL(request.url).searchParams;
  // GitHub sends people here without a state after they install the app from its own page.
  if (!params.has('state')) {
    return messagePage('kaihuman is installed', 'Now connect again from your app.');
  }
  const {
    request: original,
    data,
    headers,
  } = await oauth.finishUpstream<{ verifier: string }>(request);
  const code = params.get('code');
  if (!code) return redirect(authorizationErrorRedirect(original, 'access_denied'), headers);
  const result = await githubTokens(env, {
    code,
    code_verifier: data.verifier,
    redirect_uri: callbackUrl(env.PUBLIC_ORIGIN),
  });
  if (result.kind !== 'ok') {
    const reason = result.kind === 'refused' ? 'server_error' : 'temporarily_unavailable';
    return redirect(authorizationErrorRedirect(original, reason), headers);
  }
  const { tokens } = result;
  const [userId, repos] = await Promise.all([
    githubUserId(tokens.accessToken),
    writableRepos(tokens.accessToken),
  ]);
  if (repos.length === 0) return noRepositoryPage(env.GITHUB_INSTALL_URL, headers);
  const step: RepositoryStep = { tokens, userId, repos };
  const next = await oauth.beginUpstream(original, { data: step, headers });
  return repositoryPage(repos, next.state, env.GITHUB_INSTALL_URL, next.headers);
}

async function chooseRepository(request: Request, env: Env): Promise<Response> {
  const oauth = env.OAUTH_PROVIDER;
  const form = await request.clone().formData();
  const { request: original, data, headers } = await oauth.finishUpstream<RepositoryStep>(request);
  const repo = data.repos.find((r) => r.fullName === form.get('repo'));
  if (!repo) return messagePage('That did not work', 'Connect again from your app.', 400);
  const timeZone = String(form.get('time_zone') ?? '');
  const props: Props = {
    github: data.tokens,
    repo: repo.fullName,
    branch: repo.defaultBranch,
    timeZone: isTimeZone(timeZone) ? timeZone : 'UTC',
  };
  const { redirectTo } = await oauth.completeAuthorization({
    request: original,
    userId: data.userId,
    // Stored unencrypted, so it names nothing.
    metadata: {},
    scope: original.scope,
    props,
  });
  return redirect(redirectTo, headers);
}

const ROUTES: Record<string, (request: Request, env: Env) => Promise<Response>> = {
  'GET /authorize': showConsent,
  'POST /authorize': answerConsent,
  'GET /callback': githubCallback,
  'POST /repository': chooseRepository,
};

/** Everything that is not `/mcp`, `/token`, `/register` or OAuth metadata. */
export async function signIn(request: Request, env: Env): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (request.method === 'GET' && pathname === '/') {
    return messagePage(
      'kaihuman connector',
      `Add ${env.PUBLIC_ORIGIN}/mcp as a connector in Claude or another MCP client.`,
    );
  }
  const route = ROUTES[`${request.method} ${pathname}`];
  if (!route) return messagePage('Not found', 'There is nothing here.', 404);
  try {
    return await route(request, env);
  } catch (e) {
    // `redirectTo` is only set once the client and its redirect address are verified.
    if (e instanceof AuthorizationError && e.redirectTo) return redirect(e.redirectTo);
    if (e instanceof AuthorizationError) {
      return messagePage(
        'That did not work',
        `${e.description}. Connect again from your app.`,
        400,
      );
    }
    if (e instanceof CimdFetchError) {
      return messagePage('That did not work', 'The app that asked could not be verified.', 400);
    }
    console.error(`mcp-worker: ${pathname} failed`, e instanceof Error ? e.name : typeof e);
    return messagePage('Something went wrong', 'Try to connect again in a moment.', 502);
  }
}
