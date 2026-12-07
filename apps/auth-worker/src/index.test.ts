import { afterEach, describe, expect, it, vi } from 'vitest';
import worker, { type Env } from './index.js';

const env: Env = {
  GITHUB_CLIENT_ID: 'client-id',
  GITHUB_CLIENT_SECRET: 'client-secret',
  APP_URL: 'https://app.kaihuman.com',
  PUBLIC_ORIGIN: 'https://auth.kaihuman.com',
};

const COOKIE = '__Host-kh_oauth_state';
// RFC 7636 appendix B example values.
const CHALLENGE = 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGjSstw-cM';
const VERIFIER = 'dBjftJeZ4CVP-mJ92K1aB2Y1ZdtzN3sKF0gDu2LQCgx';

const BASE = 'https://auth.kaihuman.com';

function get(path: string, cookie?: string): Promise<Response> {
  const headers = cookie ? { Cookie: cookie } : undefined;
  return worker.fetch(new Request(`${BASE}${path}`, { headers }), env);
}

function mockGitHub(status: number, body: unknown) {
  const fetchMock = vi.fn(async () => Response.json(body, { status }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('/login', () => {
  it('redirects to GitHub with client id, callback, scope and a state cookie', async () => {
    const response = await get('/login');

    expect(response.status).toBe(302);
    const location = new URL(response.headers.get('Location') ?? '');
    expect(location.origin + location.pathname).toBe('https://github.com/login/oauth/authorize');
    expect(location.searchParams.get('client_id')).toBe('client-id');
    expect(location.searchParams.get('redirect_uri')).toBe(`${BASE}/callback`);
    expect(location.searchParams.get('scope')).toBe('repo');

    const state = location.searchParams.get('state');
    expect(state).toBeTruthy();
    const cookie = response.headers.get('Set-Cookie') ?? '';
    // `__Host-` stops a sibling subdomain from planting a state cookie (N12).
    expect(cookie.startsWith(`${COOKIE}=${state};`)).toBe(true);
    expect(cookie).toContain('Path=/;');
    expect(cookie).not.toContain('Domain');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Secure');
  });

  it('uses the configured public origin for redirect_uri, whatever host the request came to', async () => {
    const response = await worker.fetch(
      new Request('https://kaihuman-auth.example.workers.dev/login'),
      env,
    );

    const location = new URL(response.headers.get('Location') ?? '');
    expect(location.searchParams.get('redirect_uri')).toBe(`${BASE}/callback`);
  });

  it('does not send a PKCE challenge in the legacy flow', async () => {
    const response = await get('/login');

    const location = new URL(response.headers.get('Location') ?? '');
    expect(location.searchParams.has('code_challenge')).toBe(false);
    expect(location.searchParams.get('state')).not.toContain(':pkce');
  });
});

describe('/login?client=mobile', () => {
  it('marks the state in both the GitHub redirect and the cookie', async () => {
    const response = await get('/login?client=mobile');

    const state = new URL(response.headers.get('Location') ?? '').searchParams.get('state');
    expect(state).toMatch(/:mobile$/);
    expect(response.headers.get('Set-Cookie')).toContain(`${COOKIE}=${state};`);
  });

  it('does not mark the state for other client values', async () => {
    const response = await get('/login?client=web');

    const state = new URL(response.headers.get('Location') ?? '').searchParams.get('state');
    expect(state).not.toContain(':mobile');
  });
});

describe('/callback', () => {
  it('redirects a mobile login to the app scheme with the token', async () => {
    mockGitHub(200, { access_token: 'gho_token' });

    const response = await get('/callback?code=abc&state=s1:mobile', `${COOKIE}=s1:mobile`);

    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe(
      'kaihuman://auth/callback?access_token=gho_token',
    );
  });

  it('rejects a mobile-marked state that does not match the cookie', async () => {
    const fetchMock = mockGitHub(200, { access_token: 'gho_token' });

    const response = await get('/callback?code=abc&state=s1:mobile', `${COOKIE}=s1`);

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  // Compat for clients that do not send a challenge yet; deleted by B5.
  it('legacy: exchanges the code and redirects to the console with the token', async () => {
    const fetchMock = mockGitHub(200, { access_token: 'gho_token' });

    const response = await get('/callback?code=abc&state=s1', `other=1; ${COOKIE}=s1`);

    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe(
      'https://app.kaihuman.com/?access_token=gho_token',
    );
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('Set-Cookie')).toContain(`${COOKIE}=; Max-Age=0`);

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://github.com/login/oauth/access_token');
    expect(JSON.parse(init.body as string)).toEqual({
      client_id: 'client-id',
      client_secret: 'client-secret',
      code: 'abc',
      redirect_uri: `${BASE}/callback`,
    });
  });

  it('rejects a state that does not match the cookie', async () => {
    const fetchMock = mockGitHub(200, { access_token: 'gho_token' });

    const response = await get('/callback?code=abc&state=forged', `${COOKIE}=s1`);

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects a callback without a state cookie', async () => {
    mockGitHub(200, { access_token: 'gho_token' });

    const response = await get('/callback?code=abc&state=s1');

    expect(response.status).toBe(400);
  });

  it('rejects a callback without a code', async () => {
    const response = await get('/callback?state=s1', `${COOKIE}=s1`);

    expect(response.status).toBe(400);
    expect(await response.text()).toBe('Missing code');
  });

  it('reports an error GitHub sent back with a fixed text, e.g. when the user cancels', async () => {
    const response = await get('/callback?error=<b>x</b>&state=s1', `${COOKIE}=s1`);

    expect(response.status).toBe(400);
    expect(await response.text()).not.toContain('<b>');
  });

  it('reports a code GitHub refuses without echoing its error', async () => {
    mockGitHub(200, { error: 'bad_verification_code' });

    const response = await get('/callback?code=old&state=s1', `${COOKIE}=s1`);

    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain('bad_verification_code');
  });

  it('ignores the old cookie name', async () => {
    const fetchMock = mockGitHub(200, { access_token: 'gho_token' });

    const response = await get('/callback?code=abc&state=s1', 'kh_oauth_state=s1');

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reports a failed token request', async () => {
    mockGitHub(500, {});

    const response = await get('/callback?code=abc&state=s1', `${COOKIE}=s1`);

    expect(response.status).toBe(502);
  });
});

describe('expiring (GitHub App) tokens', () => {
  const pair = {
    access_token: 'ghu_access',
    refresh_token: 'ghr_refresh',
    expires_in: 28800,
    refresh_token_expires_in: 15897600,
  };

  it('passes the refresh token and expiry to the app with the access token', async () => {
    // Regression: only access_token was forwarded, so the session died when it expired after 8 h.
    mockGitHub(200, { ...pair, token_type: 'bearer', scope: '' });

    const response = await get('/callback?code=abc&state=s1:mobile', `${COOKIE}=s1:mobile`);

    const location = new URL(response.headers.get('Location') ?? '');
    expect(location.searchParams.get('access_token')).toBe('ghu_access');
    expect(location.searchParams.get('refresh_token')).toBe('ghr_refresh');
    expect(location.searchParams.get('expires_in')).toBe('28800');
    expect(location.searchParams.get('refresh_token_expires_in')).toBe('15897600');
    expect(location.searchParams.has('token_type')).toBe(false);
  });

  function postRefresh(body: unknown): Promise<Response> {
    return worker.fetch(
      new Request(`${BASE}/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
      env,
    );
  }

  it('trades a refresh token for a new pair', async () => {
    const fetchMock = mockGitHub(200, pair);

    const response = await postRefresh({ refresh_token: 'ghr_old' });

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual(pair);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://github.com/login/oauth/access_token');
    expect(JSON.parse(init.body as string)).toEqual({
      client_id: 'client-id',
      client_secret: 'client-secret',
      grant_type: 'refresh_token',
      refresh_token: 'ghr_old',
    });
  });

  it('answers 401 for a refresh token GitHub rejects', async () => {
    mockGitHub(200, { error: 'bad_refresh_token' });
    const response = await postRefresh({ refresh_token: 'ghr_used' });
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'bad_refresh_token' });
  });

  it('does not echo other GitHub errors', async () => {
    mockGitHub(200, { error: '<script>' });
    const response = await postRefresh({ refresh_token: 'r' });
    expect(JSON.stringify(await response.json())).not.toContain('<script>');
  });

  it('answers 502 when GitHub fails or the worker is misconfigured', async () => {
    mockGitHub(500, {});
    expect((await postRefresh({ refresh_token: 'r' })).status).toBe(502);
    mockGitHub(200, { error: 'incorrect_client_credentials' });
    expect((await postRefresh({ refresh_token: 'r' })).status).toBe(502);
  });

  it('rejects a request without a refresh token, and other methods', async () => {
    const fetchMock = mockGitHub(200, pair);
    expect((await postRefresh({})).status).toBe(400);
    expect((await get('/refresh')).status).toBe(405);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

function post(path: string, body: string, headers: Record<string, string> = {}): Promise<Response> {
  return worker.fetch(
    new Request(`${BASE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body,
    }),
    env,
  );
}

function postToken(body: unknown, headers: Record<string, string> = {}): Promise<Response> {
  return post('/token', JSON.stringify(body), headers);
}

describe('PKCE: /login?code_challenge=…', () => {
  it('forwards the challenge to GitHub with S256 and marks the state', async () => {
    const response = await get(`/login?code_challenge=${CHALLENGE}`);

    expect(response.status).toBe(302);
    const location = new URL(response.headers.get('Location') ?? '');
    expect(location.searchParams.get('code_challenge')).toBe(CHALLENGE);
    expect(location.searchParams.get('code_challenge_method')).toBe('S256');
    const state = location.searchParams.get('state') ?? '';
    expect(state).toMatch(/:pkce$/);
    expect(response.headers.get('Set-Cookie')).toContain(`${COOKIE}=${state};`);
  });

  it('keeps both marks for a mobile PKCE login', async () => {
    const response = await get(`/login?client=mobile&code_challenge=${CHALLENGE}`);

    const state = new URL(response.headers.get('Location') ?? '').searchParams.get('state') ?? '';
    expect(state).toContain(':mobile');
    expect(state).toContain(':pkce');
  });

  it.each([
    ['empty', ''],
    ['too short', CHALLENGE.slice(1)],
    ['too long', `${CHALLENGE}A`],
    ['bad characters', `${CHALLENGE.slice(1)}+`],
  ])('rejects a %s challenge instead of falling back to the token-in-URL flow', async (_, value) => {
    const response = await get(`/login?code_challenge=${encodeURIComponent(value)}`);

    expect(response.status).toBe(400);
    expect(response.headers.get('Location')).toBeNull();
  });
});

describe('PKCE: /callback', () => {
  it('hands GitHub code to the console and never calls GitHub', async () => {
    const fetchMock = mockGitHub(200, { access_token: 'gho_token', refresh_token: 'ghr' });

    const response = await get('/callback?code=abc&state=s1:pkce', `${COOKIE}=s1:pkce`);

    expect(response.status).toBe(302);
    const location = response.headers.get('Location') ?? '';
    expect(location).toBe('https://app.kaihuman.com/?code=abc');
    expect(location).not.toContain('access_token');
    expect(location).not.toContain('refresh_token');
    expect(response.headers.get('Set-Cookie')).toContain(`${COOKIE}=; Max-Age=0`);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(fetchMock).toHaveBeenCalledTimes(0);
  });

  it('hands the code to the app scheme for a mobile login', async () => {
    const fetchMock = mockGitHub(200, { access_token: 'gho_token' });

    const response = await get(
      '/callback?code=abc&state=s1:mobile:pkce',
      `${COOKIE}=s1:mobile:pkce`,
    );

    expect(response.headers.get('Location')).toBe('kaihuman://auth/callback?code=abc');
    expect(fetchMock).toHaveBeenCalledTimes(0);
  });

  it('still checks the state against the cookie', async () => {
    const response = await get('/callback?code=abc&state=s1:pkce', `${COOKIE}=s2:pkce`);

    expect(response.status).toBe(400);
    expect(response.headers.get('Location')).toBeNull();
  });

  it('rejects an overlong code', async () => {
    const response = await get(
      `/callback?code=${'a'.repeat(65)}&state=s1:pkce`,
      `${COOKIE}=s1:pkce`,
    );

    expect(response.status).toBe(400);
  });
});

describe('PKCE: POST /token', () => {
  it('exchanges code and verifier at GitHub and returns the token fields as JSON', async () => {
    const fetchMock = mockGitHub(200, {
      access_token: 'ghu_access',
      refresh_token: 'ghr_refresh',
      expires_in: 28800,
      token_type: 'bearer',
    });

    const response = await postToken({ code: 'abc', code_verifier: VERIFIER });

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({
      access_token: 'ghu_access',
      refresh_token: 'ghr_refresh',
      expires_in: 28800,
    });
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://github.com/login/oauth/access_token');
    expect(JSON.parse(init.body as string)).toEqual({
      client_id: 'client-id',
      client_secret: 'client-secret',
      code: 'abc',
      code_verifier: VERIFIER,
      redirect_uri: `${BASE}/callback`,
    });
  });

  it('answers 400 with a fixed message when GitHub refuses the code or verifier', async () => {
    mockGitHub(200, { error: 'bad_verification_code', error_description: '<x>' });

    const response = await postToken({ code: 'abc', code_verifier: VERIFIER });

    expect(response.status).toBe(400);
    const text = await response.text();
    expect(text).not.toContain('bad_verification_code');
    expect(text).not.toContain('<x>');
  });

  it('answers 502 when GitHub is unavailable', async () => {
    mockGitHub(500, {});

    expect((await postToken({ code: 'abc', code_verifier: VERIFIER })).status).toBe(502);
  });

  it.each([
    ['no body fields', {}],
    ['no verifier', { code: 'abc' }],
    ['no code', { code_verifier: VERIFIER }],
    ['short verifier', { code: 'abc', code_verifier: VERIFIER.slice(1) }],
    ['long verifier', { code: 'abc', code_verifier: 'a'.repeat(129) }],
    ['bad verifier characters', { code: 'abc', code_verifier: `${VERIFIER}/` }],
    ['long code', { code: 'a'.repeat(65), code_verifier: VERIFIER }],
    ['non-string code', { code: 1, code_verifier: VERIFIER }],
  ])('answers 400 for %s without calling GitHub', async (_, body) => {
    const fetchMock = mockGitHub(200, { access_token: 'x' });

    expect((await postToken(body)).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('answers 400 for a body that is not JSON', async () => {
    const fetchMock = mockGitHub(200, { access_token: 'x' });

    expect((await post('/token', 'not json')).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('answers 413 for a body over 4 KB', async () => {
    const fetchMock = mockGitHub(200, { access_token: 'x' });
    const big = JSON.stringify({ code: 'abc', code_verifier: VERIFIER, pad: 'a'.repeat(5000) });

    expect((await post('/token', big)).status).toBe(413);
    expect((await post('/refresh', big)).status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('answers 413 for an oversized body even when Content-Length is missing or wrong', async () => {
    mockGitHub(200, { access_token: 'x' });
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let i = 0; i < 5; i++) controller.enqueue(new Uint8Array(1024).fill(32));
        controller.close();
      },
    });
    const request = new Request(`${BASE}/token`, {
      method: 'POST',
      body: stream,
      // @ts-expect-error: Node needs `duplex` for a streamed body; the Workers types omit it.
      duplex: 'half',
    });

    expect((await worker.fetch(request, env)).status).toBe(413);
  });

  it('allows the console origin and no other', async () => {
    mockGitHub(200, { access_token: 'x' });

    const allowed = await postToken(
      { code: 'abc', code_verifier: VERIFIER },
      { Origin: 'https://app.kaihuman.com' },
    );
    expect(allowed.headers.get('Access-Control-Allow-Origin')).toBe('https://app.kaihuman.com');
    expect(allowed.headers.get('Access-Control-Allow-Credentials')).toBeNull();

    const evil = await postToken(
      { code: 'abc', code_verifier: VERIFIER },
      { Origin: 'https://evil.example' },
    );
    expect(evil.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('answers a CORS preflight for the console origin only', async () => {
    const preflight = (origin: string) =>
      worker.fetch(
        new Request(`${BASE}/token`, {
          method: 'OPTIONS',
          headers: {
            Origin: origin,
            'Access-Control-Request-Method': 'POST',
            'Access-Control-Request-Headers': 'content-type',
          },
        }),
        env,
      );

    const allowed = await preflight('https://app.kaihuman.com');
    expect(allowed.status).toBe(204);
    expect(allowed.headers.get('Access-Control-Allow-Origin')).toBe('https://app.kaihuman.com');
    expect(allowed.headers.get('Access-Control-Allow-Methods')).toContain('POST');
    expect(allowed.headers.get('Access-Control-Allow-Headers')?.toLowerCase()).toContain(
      'content-type',
    );

    const evil = await preflight('https://evil.example');
    expect(evil.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('sends no CORS headers on other paths', async () => {
    mockGitHub(200, { access_token: 'x' });
    const response = await post('/refresh', JSON.stringify({ refresh_token: 'r' }), {
      Origin: 'https://app.kaihuman.com',
    });
    expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('rejects other methods', async () => {
    expect((await get('/token')).status).toBe(405);
  });
});

describe('no path but the legacy one puts a token in a redirect', () => {
  it('holds for every redirect the PKCE flow produces', async () => {
    mockGitHub(200, { access_token: 'gho_token', refresh_token: 'ghr' });
    const responses = [
      await get(`/login?code_challenge=${CHALLENGE}`),
      await get(`/login?client=mobile&code_challenge=${CHALLENGE}`),
      await get('/callback?code=abc&state=s1:pkce', `${COOKIE}=s1:pkce`),
      await get('/callback?code=abc&state=s1:mobile:pkce', `${COOKIE}=s1:mobile:pkce`),
      await postToken({ code: 'abc', code_verifier: VERIFIER }),
    ];
    for (const response of responses) {
      const location = response.headers.get('Location') ?? '';
      expect(location).not.toMatch(/access_token|refresh_token|gho_token|ghr/);
    }
  });
});

describe('every response', () => {
  it('carries X-Content-Type-Options: nosniff', async () => {
    mockGitHub(200, { access_token: 'x' });
    const responses = [
      await get('/login'),
      await get('/callback?code=abc&state=s1', `${COOKIE}=s1`),
      await get('/callback'),
      await get('/nope'),
      await postToken({}),
      await post('/refresh', '{}'),
    ];
    for (const response of responses) {
      expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    }
  });
});

describe('other requests', () => {
  it('returns 404 for unknown paths', async () => {
    expect((await get('/gh/login')).status).toBe(404);
  });

  it('returns 405 for other methods', async () => {
    const response = await worker.fetch(new Request(`${BASE}/login`, { method: 'POST' }), env);
    expect(response.status).toBe(405);
  });
});

describe('POST /logout', () => {
  const body = { access_token: 'gho_fake_token' };

  it('revokes the token at GitHub with Basic auth and answers 204', async () => {
    const fetchMock = mockGitHub(204, {});
    const response = await post('/logout', JSON.stringify(body), {
      Origin: 'https://app.kaihuman.com',
    });

    expect(response.status).toBe(204);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('https://app.kaihuman.com');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.github.com/applications/client-id/token');
    expect(init.method).toBe('DELETE');
    expect((init.headers as Record<string, string>).Authorization).toBe(
      `Basic ${btoa('client-id:client-secret')}`,
    );
    expect(JSON.parse(String(init.body))).toEqual({ access_token: 'gho_fake_token' });
  });

  it('answers 204 when GitHub does not know the token, or is down', async () => {
    mockGitHub(404, { message: 'Not Found' });
    expect((await post('/logout', JSON.stringify(body))).status).toBe(204);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new Error('down'))),
    );
    expect((await post('/logout', JSON.stringify(body))).status).toBe(204);
  });

  it('answers 204 without calling GitHub for a missing token, and 413 for a large body', async () => {
    const fetchMock = mockGitHub(204, {});
    expect((await post('/logout', '{}')).status).toBe(204);
    expect((await post('/logout', 'not json')).status).toBe(204);
    expect((await post('/logout', JSON.stringify({ access_token: 'x'.repeat(5000) }))).status).toBe(
      413,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('answers a preflight and rejects other methods', async () => {
    const preflight = await worker.fetch(
      new Request(`${BASE}/logout`, {
        method: 'OPTIONS',
        headers: { Origin: 'https://app.kaihuman.com' },
      }),
      env,
    );
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('Access-Control-Allow-Origin')).toBe('https://app.kaihuman.com');
    expect((await get('/logout')).status).toBe(405);
  });
});
