import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authUser, clearAuthCache } from './auth.js';
import type { Env } from './env.js';

const env = { GITHUB_CLIENT_ID: 'Iv1.fakeclientid', GITHUB_CLIENT_SECRET: 'fake-secret' } as Env;
const CHECK_URL = 'https://api.github.com/applications/Iv1.fakeclientid/token';

/** An obviously fake token with the shape GitHub gives OAuth user tokens. */
const fake = (name: string): string => `gho_${name.padEnd(36, 'x')}`;

function request(authorization?: string): Request {
  const headers = authorization ? { Authorization: authorization } : undefined;
  return new Request('https://docs.kaihuman.com/api/files', { headers });
}

function gitHub(status: number, body: unknown = {}) {
  return vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
    Response.json(body, { status }),
  );
}

const ours = (id: number) => gitHub(200, { token: 'redacted', user: { id, login: 'octo' } });

async function errorOf(
  result: { id: number; login: string } | Response,
): Promise<[number, string]> {
  expect(result).toBeInstanceOf(Response);
  const response = result as Response;
  return [response.status, ((await response.json()) as { error: string }).error];
}

beforeEach(() => clearAuthCache());

describe('authUser', () => {
  it('checks the token with GitHub as our OAuth app and returns user.id', async () => {
    const token = fake('abc');
    const fetchMock = ours(42);

    expect(await authUser(request(`Bearer ${token}`), env, fetchMock)).toEqual({
      id: 42,
      login: 'octo',
    });

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toBe(CHECK_URL);
    expect(init?.method).toBe('POST');
    const headers = new Headers(init?.headers);
    expect(headers.get('Authorization')).toBe(`Basic ${btoa('Iv1.fakeclientid:fake-secret')}`);
    expect(headers.get('User-Agent')).toBeTruthy();
    // The user token travels only in the body, never in a header.
    for (const [, value] of headers) expect(value).not.toContain(token);
    expect(JSON.parse(String(init?.body))).toEqual({ access_token: token });
  });

  it.each([
    undefined,
    'gho_abc',
    'Basic Zm9vOmJhcg==',
    'Bearer ',
    'Bearer a b',
    'Bearer abc',
    'Bearer gho_short',
    `Bearer ghp_${'x'.repeat(36)}`,
    `Bearer github_pat_${'x'.repeat(40)}`,
    `Bearer gho_${'x'.repeat(19)}`,
    `Bearer gho_${'x'.repeat(35)}-`,
  ])('refuses a missing or malformed bearer %s without any outbound request', async (header) => {
    const fetchMock = ours(42);
    expect(await errorOf(await authUser(request(header), env, fetchMock))).toEqual([
      401,
      'Sign in to kaihuman again.',
    ]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('accepts the ghu_ prefix of GitHub App user tokens', async () => {
    const token = `ghu_${'y'.repeat(36)}`;
    expect(await authUser(request(`Bearer ${token}`), env, ours(5))).toEqual({
      id: 5,
      login: 'octo',
    });
  });

  it.each([
    404, 422,
  ])('maps GitHub %i (token of another app, or revoked) to 401', async (status) => {
    expect(
      await errorOf(await authUser(request(`Bearer ${fake('old')}`), env, gitHub(status))),
    ).toEqual([401, 'Sign in to kaihuman again.']);
  });

  it.each([500, 403, 401])('maps GitHub %i to 502', async (status) => {
    expect(
      await errorOf(await authUser(request(`Bearer ${fake('t')}`), env, gitHub(status))),
    ).toEqual([502, 'GitHub is not reachable.']);
  });

  it('maps a network error or a body without user.id to 502', async () => {
    const down = vi.fn(async () => {
      throw new TypeError('fetch failed');
    });
    const bearer = `Bearer ${fake('t')}`;
    expect((await errorOf(await authUser(request(bearer), env, down)))[0]).toBe(502);
    expect((await errorOf(await authUser(request(bearer), env, gitHub(200, {}))))[0]).toBe(502);
    // The `/user` shape (id at the top level) is not the check-token shape.
    expect((await errorOf(await authUser(request(bearer), env, gitHub(200, { id: 1 }))))[0]).toBe(
      502,
    );
  });

  it('refuses an answer without a plausible login', async () => {
    const bearer = `Bearer ${fake('l')}`;
    for (const user of [{ id: 1 }, { id: 1, login: '' }, { id: 1, login: '<b>x</b>' }]) {
      clearAuthCache();
      const answer = await authUser(request(bearer), env, gitHub(200, { user }));
      expect((await errorOf(answer))[0]).toBe(502);
    }
  });

  it('caches a user for 60 seconds, so a revoked token dies quickly', async () => {
    let now = 1_000_000;
    const fetchMock = ours(7);
    const clock = () => now;
    const bearer = `Bearer ${fake('c')}`;

    await authUser(request(bearer), env, fetchMock, clock);
    now += 60_000 - 1;
    expect(await authUser(request(bearer), env, fetchMock, clock)).toEqual({
      id: 7,
      login: 'octo',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    now += 1;
    await authUser(request(bearer), env, fetchMock, clock);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('keys the cache by token', async () => {
    const ok = ours(7);
    await authUser(request(`Bearer ${fake('one')}`), env, ok);
    await authUser(request(`Bearer ${fake('two')}`), env, ok);
    expect(ok).toHaveBeenCalledTimes(2);
  });

  it('remembers a token GitHub refused for 60 seconds', async () => {
    let now = 1_000_000;
    const clock = () => now;
    const refused = gitHub(404);
    const bearer = `Bearer ${fake('garbage')}`;

    await authUser(request(bearer), env, refused, clock);
    now += 60_000 - 1;
    expect(await errorOf(await authUser(request(bearer), env, refused, clock))).toEqual([
      401,
      'Sign in to kaihuman again.',
    ]);
    expect(refused).toHaveBeenCalledTimes(1);

    now += 1;
    await authUser(request(bearer), env, refused, clock);
    expect(refused).toHaveBeenCalledTimes(2);
  });

  it('does not cache GitHub outages', async () => {
    const down = gitHub(500);
    await authUser(request(`Bearer ${fake('t')}`), env, down);
    await authUser(request(`Bearer ${fake('t')}`), env, down);
    expect(down).toHaveBeenCalledTimes(2);
  });

  it('keeps both caches bounded', async () => {
    const refused = gitHub(404);
    for (let i = 0; i < 1001; i++)
      await authUser(request(`Bearer ${fake(`bad${i}`)}`), env, refused);
    // The first entry was evicted to make room, so GitHub is asked again.
    await authUser(request(`Bearer ${fake('bad0')}`), env, refused);
    expect(refused).toHaveBeenCalledTimes(1002);
  });
});
