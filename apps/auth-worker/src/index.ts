/**
 * GitHub OAuth sign-in for the kaihuman console.
 *
 * PKCE flow (current clients): `/login?code_challenge=…` forwards the S256 challenge to GitHub.
 * `/callback` hands GitHub's one-time `code` to the app without exchanging it, and `POST /token`
 * exchanges it only together with the `code_verifier` the client kept. A code that leaks from a
 * redirect is useless without the verifier, which never leaves the client that started the login.
 *
 * Legacy flow (clients that send no challenge, removed by B5): `/callback` exchanges the code and
 * redirects to the app with the token in the URL.
 *
 * The worker has no storage bindings and never logs a token, so a token exists only in the request
 * that hands it to the client.
 *
 * GitHub App user tokens expire after 8 hours. GitHub then also returns a refresh token, which is
 * passed on with the access token; `POST /refresh` trades it for a new pair, because that exchange
 * needs the client secret too.
 */

export interface Env {
  GITHUB_CLIENT_ID: string;
  GITHUB_CLIENT_SECRET: string;
  /** Where the console runs, e.g. `https://app.kaihuman.com`. */
  APP_URL: string;
  /**
   * The origin GitHub redirects back to, e.g. `https://auth.kaihuman.com`. A constant rather than
   * the request origin, so another hostname serving the worker cannot change `redirect_uri`.
   */
  PUBLIC_ORIGIN: string;
}

// `__Host-` forbids a `Domain` attribute, so a sibling subdomain cannot plant a state of its choice.
const STATE_COOKIE = '__Host-kh_oauth_state';
const STATE_MAX_AGE_SECONDS = 600;
// Where the native app receives the result. Marked in the state so it is covered by the same
// strict state/cookie equality check as the rest of the state.
const MOBILE_REDIRECT = 'kaihuman://auth/callback';
const MOBILE_STATE_MARK = 'mobile';
const PKCE_STATE_MARK = 'pkce';
const GITHUB_TOKEN_URL = 'https://github.com/login/oauth/access_token';

// base64url of a SHA-256 digest is exactly 43 characters.
const CHALLENGE_PATTERN = /^[A-Za-z0-9_-]{43}$/;
// RFC 7636 section 4.1.
const VERIFIER_PATTERN = /^[A-Za-z0-9._~-]{43,128}$/;
const MAX_CODE_LENGTH = 64;
const MAX_BODY_BYTES = 4096;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const response = await route(request, env);
    response.headers.set('X-Content-Type-Options', 'nosniff');
    return response;
  },
};

async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname === '/token') {
    if (request.method === 'OPTIONS') return preflight(request, env);
    const response =
      request.method === 'POST' ? await token(request, env) : text('Method not allowed', 405);
    return withCors(response, request, env);
  }
  if (url.pathname === '/logout') {
    if (request.method === 'OPTIONS') return preflight(request, env);
    const response =
      request.method === 'POST' ? await logout(request, env) : text('Method not allowed', 405);
    return withCors(response, request, env);
  }
  if (url.pathname === '/refresh') {
    return request.method === 'POST' ? refresh(request, env) : text('Method not allowed', 405);
  }
  if (request.method !== 'GET') {
    return text('Method not allowed', 405);
  }
  switch (url.pathname) {
    case '/login':
      return login(url, env);
    case '/callback':
      return callback(request, url, env);
    default:
      return text('Not found', 404);
  }
}

function login(url: URL, env: Env): Response {
  const authorize = new URL('https://github.com/login/oauth/authorize');
  authorize.searchParams.set('client_id', env.GITHUB_CLIENT_ID);
  authorize.searchParams.set('redirect_uri', callbackUrl(env));
  authorize.searchParams.set('scope', 'repo');

  const marks: string[] = [];
  if (url.searchParams.get('client') === 'mobile') marks.push(MOBILE_STATE_MARK);
  // A malformed challenge is refused rather than ignored: ignoring it would silently downgrade
  // the client to the legacy flow, which puts the token in a URL.
  if (url.searchParams.has('code_challenge')) {
    const challenge = url.searchParams.get('code_challenge') ?? '';
    if (!CHALLENGE_PATTERN.test(challenge)) return text('Invalid code_challenge', 400);
    authorize.searchParams.set('code_challenge', challenge);
    authorize.searchParams.set('code_challenge_method', 'S256');
    marks.push(PKCE_STATE_MARK);
  }

  // The state ties the callback to a login this browser started, so another site cannot
  // log the user into an account of its choosing.
  const state = [crypto.randomUUID(), ...marks].join(':');
  authorize.searchParams.set('state', state);

  return redirect(authorize.toString(), stateCookie(state, STATE_MAX_AGE_SECONDS));
}

async function callback(request: Request, url: URL, env: Env): Promise<Response> {
  if (url.searchParams.has('error')) {
    return text('GitHub sign-in was cancelled or failed. Please sign in again.', 400);
  }

  const code = url.searchParams.get('code');
  if (!code) {
    return text('Missing code', 400);
  }
  if (code.length > MAX_CODE_LENGTH) {
    return text('Invalid code', 400);
  }

  const state = url.searchParams.get('state');
  if (!state || state !== readCookie(request, STATE_COOKIE)) {
    return text('Sign-in expired or was not started here. Please sign in again.', 400);
  }

  // The state equals the cookie this worker set at `/login`, so its marks are ours.
  const marks = new Set(state.split(':').slice(1));
  const target = new URL(marks.has(MOBILE_STATE_MARK) ? MOBILE_REDIRECT : env.APP_URL);

  if (marks.has(PKCE_STATE_MARK)) {
    // GitHub's code is bound to the client's challenge; only `POST /token` with the verifier
    // turns it into a token. This redirect must never carry a token.
    target.searchParams.set('code', code);
    return redirect(target.toString(), stateCookie('', 0));
  }

  const result = await exchange(env, { code, redirect_uri: callbackUrl(env) });
  if (result.kind !== 'ok') {
    return text('GitHub token exchange failed. Please sign in again.', 502);
  }
  for (const [key, value] of Object.entries(tokenFields(result.body))) {
    target.searchParams.set(key, String(value));
  }
  return redirect(target.toString(), stateCookie('', 0));
}

/** `POST /token {"code": "...", "code_verifier": "..."}` → the token fields as JSON. */
async function token(request: Request, env: Env): Promise<Response> {
  const input = await readJson(request);
  if (input.kind === 'too_large') return json({ error: 'body_too_large' }, 413);
  const fields = input.kind === 'ok' ? (input.value as Record<string, unknown> | null) : null;
  const code = fields?.code;
  const verifier = fields?.code_verifier;
  if (
    typeof code !== 'string' ||
    !code ||
    code.length > MAX_CODE_LENGTH ||
    typeof verifier !== 'string' ||
    !VERIFIER_PATTERN.test(verifier)
  ) {
    return json({ error: 'invalid_request' }, 400);
  }

  const result = await exchange(env, {
    code,
    code_verifier: verifier,
    redirect_uri: callbackUrl(env),
  });
  if (result.kind === 'unavailable') return json({ error: 'github_unavailable' }, 502);
  if (result.kind === 'refused') return json({ error: 'invalid_grant' }, 400);
  return json(tokenFields(result.body), 200);
}

/** `POST /refresh {"refresh_token": "..."}` → the new token pair. GitHub rotates the refresh token. */
async function refresh(request: Request, env: Env): Promise<Response> {
  const input = await readJson(request);
  if (input.kind === 'too_large') return json({ error: 'body_too_large' }, 413);
  const refreshToken =
    input.kind === 'ok' ? (input.value as { refresh_token?: unknown } | null)?.refresh_token : null;
  if (typeof refreshToken !== 'string' || !refreshToken) {
    return json({ error: 'missing_refresh_token' }, 400);
  }
  const result = await exchange(env, { grant_type: 'refresh_token', refresh_token: refreshToken });
  if (result.kind === 'unavailable') return json({ error: 'github_unavailable' }, 502);
  if (result.kind === 'refused') {
    // Only a rejected refresh token means signing in again; a misconfigured worker must not.
    return result.error === 'bad_refresh_token'
      ? json({ error: 'bad_refresh_token' }, 401)
      : json({ error: 'github_error' }, 502);
  }
  return json(tokenFields(result.body), 200);
}

/**
 * `POST /logout {"access_token": "..."}` revokes the token at GitHub. Always 204, so the answer
 * says nothing about whether a token was valid; a failure must never block a client's sign-out.
 */
async function logout(request: Request, env: Env): Promise<Response> {
  const input = await readJson(request);
  if (input.kind === 'too_large') return json({ error: 'body_too_large' }, 413);
  const accessToken =
    input.kind === 'ok' ? (input.value as { access_token?: unknown } | null)?.access_token : null;
  if (typeof accessToken === 'string' && accessToken) {
    await fetch(
      `https://api.github.com/applications/${encodeURIComponent(env.GITHUB_CLIENT_ID)}/token`,
      {
        method: 'DELETE',
        headers: {
          Authorization: `Basic ${btoa(`${env.GITHUB_CLIENT_ID}:${env.GITHUB_CLIENT_SECRET}`)}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
          'User-Agent': 'kaihuman-auth',
        },
        body: JSON.stringify({ access_token: accessToken }),
      },
    ).catch(() => undefined);
  }
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}

interface TokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  refresh_token_expires_in?: number;
  error?: string;
}

type ExchangeResult =
  | { kind: 'ok'; body: TokenResponse }
  // GitHub answers 200 with `error` for a bad or reused code, verifier or refresh token.
  | { kind: 'refused'; error: string | undefined }
  | { kind: 'unavailable' };

async function exchange(env: Env, params: Record<string, string>): Promise<ExchangeResult> {
  const response = await fetch(GITHUB_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      client_id: env.GITHUB_CLIENT_ID,
      client_secret: env.GITHUB_CLIENT_SECRET,
      ...params,
    }),
  }).catch(() => null);
  if (!response?.ok) return { kind: 'unavailable' };
  const body = (await response.json().catch(() => ({}))) as TokenResponse;
  if (!body.access_token) return { kind: 'refused', error: body.error };
  return { kind: 'ok', body };
}

/** The fields a client keeps; the expiry ones only exist for expiring (GitHub App) tokens. */
function tokenFields(body: TokenResponse): Record<string, string | number> {
  const fields: Record<string, string | number> = {};
  for (const key of [
    'access_token',
    'refresh_token',
    'expires_in',
    'refresh_token_expires_in',
  ] as const) {
    const value = body[key];
    if (value !== undefined && value !== null && value !== '') fields[key] = value;
  }
  return fields;
}

type JsonInput = { kind: 'ok'; value: unknown } | { kind: 'invalid' } | { kind: 'too_large' };

/** Parses a JSON body of at most `MAX_BODY_BYTES`, whatever `Content-Length` claims. */
async function readJson(request: Request): Promise<JsonInput> {
  const declared = Number(request.headers.get('Content-Length'));
  if (declared > MAX_BODY_BYTES) return { kind: 'too_large' };
  if (!request.body) return { kind: 'invalid' };

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel().catch(() => undefined);
      return { kind: 'too_large' };
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return { kind: 'ok', value: JSON.parse(new TextDecoder().decode(bytes)) };
  } catch {
    return { kind: 'invalid' };
  }
}

/** The console's origin when the request comes from it exactly; otherwise no CORS access. */
function allowedOrigin(request: Request, env: Env): string | null {
  const origin = request.headers.get('Origin');
  return origin !== null && origin === new URL(env.APP_URL).origin ? origin : null;
}

function withCors(response: Response, request: Request, env: Env): Response {
  response.headers.append('Vary', 'Origin');
  const origin = allowedOrigin(request, env);
  if (origin) response.headers.set('Access-Control-Allow-Origin', origin);
  return response;
}

function preflight(request: Request, env: Env): Response {
  const response = new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  if (allowedOrigin(request, env)) {
    response.headers.set('Access-Control-Allow-Methods', 'POST');
    response.headers.set('Access-Control-Allow-Headers', 'Content-Type');
    response.headers.set('Access-Control-Max-Age', '600');
  }
  return withCors(response, request, env);
}

function json(body: unknown, status: number): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

function callbackUrl(env: Env): string {
  return `${env.PUBLIC_ORIGIN}/callback`;
}

function stateCookie(value: string, maxAge: number): string {
  return `${STATE_COOKIE}=${value}; Max-Age=${maxAge}; Path=/; HttpOnly; Secure; SameSite=Lax`;
}

function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.get('Cookie') ?? '';
  for (const part of header.split(';')) {
    const [key, ...value] = part.trim().split('=');
    if (key === name) return value.join('=');
  }
  return undefined;
}

function redirect(location: string, cookie: string): Response {
  return new Response(null, {
    status: 302,
    headers: {
      Location: location,
      'Set-Cookie': cookie,
      // A legacy callback redirect carries the token: keep it out of caches and Referer headers.
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
    },
  });
}

function text(message: string, status: number): Response {
  return new Response(message, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
