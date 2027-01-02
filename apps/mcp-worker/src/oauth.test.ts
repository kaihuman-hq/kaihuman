import { createHash } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Env, WorkerContext } from './env.js';
import worker from './index.js';
import { FakeGithub } from './testing/fake-github.js';
import { FakeKv } from './testing/fake-kv.js';

const ORIGIN = 'https://mcp.kaihuman.com';
const REDIRECT = 'https://agent.example/callback';
const VERIFIER = 'v'.repeat(50);

let github: FakeGithub;
let kv: FakeKv;
let env: Env;
/** The browser's cookie jar. */
let cookies: Map<string, string>;

beforeEach(() => {
  github = new FakeGithub();
  kv = new FakeKv();
  cookies = new Map();
  env = {
    OAUTH_KV: kv,
    PUBLIC_ORIGIN: ORIGIN,
    GITHUB_CLIENT_ID: 'gh-client',
    GITHUB_CLIENT_SECRET: 'gh-secret',
    GITHUB_INSTALL_URL: 'https://github.com/apps/x/installations/new',
  } as Env;
  vi.stubGlobal('fetch', github.fetch);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const send = (path: string, init?: RequestInit): Promise<Response> => {
  const ctx = { props: undefined, waitUntil() {}, passThroughOnException() {} } as WorkerContext;
  return worker.fetch(new Request(new URL(path, ORIGIN), init), env, ctx);
};

/** A request from the user's browser, which keeps cookies. */
async function browse(path: string, form?: Record<string, string>): Promise<Response> {
  const cookie = [...cookies].map(([k, v]) => `${k}=${v}`).join('; ');
  const response = await send(path, {
    ...(form && { method: 'POST', body: new URLSearchParams(form) }),
    headers: { Cookie: cookie, ...(form && { Origin: ORIGIN }) },
  });
  for (const line of response.headers.getSetCookie()) {
    const [pair = ''] = line.split(';');
    const at = pair.indexOf('=');
    if (/max-age=0/i.test(line)) cookies.delete(pair.slice(0, at));
    else cookies.set(pair.slice(0, at), pair.slice(at + 1));
  }
  return response;
}

async function register(name = 'Agent'): Promise<string> {
  const response = await send('/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_name: name,
      redirect_uris: [REDIRECT],
      token_endpoint_auth_method: 'none',
    }),
  });
  expect(response.status).toBe(201);
  return ((await response.json()) as { client_id: string }).client_id;
}

const authorizePath = (clientId: string): string =>
  `/authorize?${new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: REDIRECT,
    state: 'client-state',
    code_challenge: createHash('sha256').update(VERIFIER).digest('base64url'),
    code_challenge_method: 'S256',
    resource: `${ORIGIN}/mcp`,
  })}`;

const field = (html: string, pattern: RegExp): string => pattern.exec(html)?.[1] ?? '';

async function consent(clientId: string, decision = 'approve'): Promise<Response> {
  const html = await (await browse(authorizePath(clientId))).text();
  return browse('/authorize', { handle: field(html, /name="handle" value="([^"]+)"/), decision });
}

/** Up to the page that asks for the repository. */
async function toRepositoryPage(clientId: string): Promise<Response> {
  const toGithub = new URL((await consent(clientId)).headers.get('Location') ?? '');
  expect(toGithub.origin + toGithub.pathname).toBe('https://github.com/login/oauth/authorize');
  expect(toGithub.searchParams.get('redirect_uri')).toBe(`${ORIGIN}/callback`);
  const state = encodeURIComponent(toGithub.searchParams.get('state') ?? '');
  return browse(`/callback?code=gh-code&state=${state}`);
}

const repositoryAction = (html: string): string => field(html, /action="(\/repository[^"]+)"/);

const token = (params: Record<string, string>): Promise<Response> =>
  send('/token', { method: 'POST', body: new URLSearchParams(params) });

interface Tokens {
  access_token: string;
  refresh_token: string;
}

async function connect(clientId: string): Promise<Tokens> {
  const html = await (await toRepositoryPage(clientId)).text();
  const done = await browse(repositoryAction(html), {
    repo: github.repo,
    time_zone: 'Asia/Tokyo',
  });
  const back = new URL(done.headers.get('Location') ?? '');
  expect(back.origin + back.pathname).toBe(REDIRECT);
  expect(back.searchParams.get('state')).toBe('client-state');
  const response = await token({
    grant_type: 'authorization_code',
    client_id: clientId,
    code: back.searchParams.get('code') ?? '',
    redirect_uri: REDIRECT,
    code_verifier: VERIFIER,
  });
  expect(response.status).toBe(200);
  return (await response.json()) as Tokens;
}

const mcpClient = async (accessToken: string): Promise<Client> => {
  const client = new Client({ name: 'test', version: '1' });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${ORIGIN}/mcp`), {
      fetch: (url, init) => send(String(url), init),
      requestInit: { headers: { Authorization: `Bearer ${accessToken}` } },
    }),
  );
  return client;
};

describe('discovery', () => {
  it('points an unauthenticated client at the sign-in', async () => {
    const response = await send('/mcp', { method: 'POST', body: '{}' });
    expect(response.status).toBe(401);
    const url = field(
      response.headers.get('WWW-Authenticate') ?? '',
      /resource_metadata="([^"]+)"/,
    );
    const metadata = await (await send(url)).json();
    expect(metadata).toMatchObject({
      resource: `${ORIGIN}/mcp`,
      authorization_servers: [ORIGIN],
    });
    const server = await (await send('/.well-known/oauth-authorization-server')).json();
    expect(server).toMatchObject({
      issuer: ORIGIN,
      registration_endpoint: `${ORIGIN}/register`,
      code_challenge_methods_supported: ['S256'],
    });
  });
});

describe('sign-in', () => {
  it('connects an agent that can then change a widget', async () => {
    const { access_token } = await connect(await register());
    const client = await mcpClient(access_token);
    const result = await client.callTool({
      name: 'todo_add',
      arguments: { text: 'from an agent' },
    });
    expect(result.isError).toBeFalsy();
    expect(github.files.get('.kh/inbox.todos.md')).toContain('from an agent');
    const listing = await client.callTool({ name: 'list_widgets', arguments: {} });
    expect(JSON.stringify(listing.content)).toContain('Asia/Tokyo');
  });

  it('keeps GitHub tokens out of storage in readable form', async () => {
    await connect(await register());
    const stored = [...kv.data].flat().join('\n');
    expect(stored).not.toContain('ghu_first');
    expect(stored).not.toContain('ghr_first');
    expect(stored).not.toContain(github.repo);
  });

  it('escapes the name an app registered with and shows where access goes', async () => {
    const response = await browse(authorizePath(await register('<script>alert(1)</script>')));
    const html = await response.text();
    expect(html).not.toContain('<script>');
    expect(html).toContain('agent.example');
    expect(response.headers.get('Content-Security-Policy')).toContain("frame-ancestors 'none'");
  });

  it('goes back to the app when the user cancels', async () => {
    const response = await consent(await register(), 'deny');
    const back = new URL(response.headers.get('Location') ?? '');
    expect(back.origin + back.pathname).toBe(REDIRECT);
    expect(back.searchParams.get('error')).toBe('access_denied');
  });

  it('refuses a consent answer and a callback from another browser', async () => {
    const clientId = await register();
    const html = await (await browse(authorizePath(clientId))).text();
    const handle = field(html, /name="handle" value="([^"]+)"/);
    const mine = new Map(cookies);
    cookies.clear();
    expect((await browse('/authorize', { handle, decision: 'approve' })).status).toBe(400);
    cookies = mine;
    const toGithub = new URL((await consent(clientId)).headers.get('Location') ?? '');
    cookies.clear();
    const state = encodeURIComponent(toGithub.searchParams.get('state') ?? '');
    expect((await browse(`/callback?code=c&state=${state}`)).status).toBe(400);
    expect(github.tokenRequests).toEqual([]);
  });

  it('accepts only a repository it offered', async () => {
    const html = await (await toRepositoryPage(await register())).text();
    const response = await browse(repositoryAction(html), { repo: 'someone/else' });
    expect(response.status).toBe(400);
  });

  it('explains how to give access when there is no repository', async () => {
    github.repos = [];
    const response = await toRepositoryPage(await register());
    expect(response.status).toBe(403);
    expect(await response.text()).toContain('installations/new');
  });

  it('never redirects to an address the app did not register', async () => {
    const path = authorizePath(await register()).replace('agent.example', 'evil.example');
    const response = await browse(path);
    expect(response.status).toBe(400);
    expect(response.headers.get('Location')).toBeNull();
  });
});

describe('renewing', () => {
  const later = (hours: number) => {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + hours * 3_600_000 });
  };
  const refresh = (clientId: string, refreshToken: string) =>
    token({ grant_type: 'refresh_token', client_id: clientId, refresh_token: refreshToken });

  it('renews the GitHub token before it runs out', async () => {
    const clientId = await register();
    const first = await connect(clientId);
    const early = (await (await refresh(clientId, first.refresh_token)).json()) as Tokens;
    expect(github.tokenRequests).toHaveLength(1);

    later(7);
    github.tokenAnswer = () => ({
      access_token: 'ghu_second',
      refresh_token: 'ghr_second',
      expires_in: 28_800,
    });
    const second = (await (await refresh(clientId, early.refresh_token)).json()) as Tokens;
    expect(github.tokenRequests[1]).toMatchObject({ refresh_token: 'ghr_first' });

    const used: (string | null)[] = [];
    vi.stubGlobal('fetch', (input: string, init?: RequestInit) => {
      used.push(new Headers(init?.headers).get('Authorization'));
      return github.fetch(input, init);
    });
    const client = await mcpClient(second.access_token);
    await client.callTool({ name: 'list_widgets', arguments: {} });
    expect(new Set(used)).toEqual(new Set(['Bearer ghu_second']));
  });

  it('ends the connection when the user revoked it on GitHub', async () => {
    const clientId = await register();
    const { refresh_token } = await connect(clientId);
    later(7);
    github.tokenAnswer = () => ({ error: 'bad_refresh_token' });
    const response = await refresh(clientId, refresh_token);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: 'invalid_grant' });
  });

  it('keeps the connection when GitHub is down', async () => {
    const clientId = await register();
    const { refresh_token } = await connect(clientId);
    later(7);
    vi.stubGlobal('fetch', async () => new Response('', { status: 502 }));
    expect((await refresh(clientId, refresh_token)).status).toBe(503);
    vi.stubGlobal('fetch', github.fetch);
    expect((await refresh(clientId, refresh_token)).status).toBe(200);
  });
});
