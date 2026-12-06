import { authStore, configureCoreStorage, InMemoryStorageAdapter } from '@kaihuman/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { challengeOf, LoginScreenController } from './login-screen.js';

const GATEWAY = 'https://auth.example.com/login';
const VERIFIER = 'v'.repeat(43);

let fetchSpy: ReturnType<
  typeof vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>
>;
// After a session is set the store also asks GitHub for the profile; count only redemptions.
const tokenCalls = () => fetchSpy.mock.calls.filter(([input]) => String(input).endsWith('/token'));

beforeEach(() => {
  configureCoreStorage(new InMemoryStorageAdapter());
  authStore.token.value = null;
  fetchSpy = vi.fn(async (input: RequestInfo | URL) =>
    String(input).endsWith('/token')
      ? Response.json({ access_token: 'ghu_new', refresh_token: 'ghr_new', expires_in: 28800 })
      : new Response('{}', { status: 500 }),
  );
  vi.stubGlobal('fetch', fetchSpy);
});

afterEach(() => vi.unstubAllGlobals());

const controller = () => new LoginScreenController(GATEWAY, () => VERIFIER);

describe('LoginScreenController PKCE', () => {
  it('computes the S256 challenge (RFC 7636 appendix B)', () => {
    expect(challengeOf('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    );
  });

  it('sends only the challenge of the verifier it keeps', () => {
    const url = new URL(controller().buildLoginUrl());
    expect(url.searchParams.get('client')).toBe('mobile');
    expect(url.searchParams.get('code_challenge')).toBe(challengeOf(VERIFIER));
    expect(url.search).not.toContain(VERIFIER);
  });

  it('ignores every auth callback when no sign-in was started', async () => {
    // Regression (H2 mobile): any app or page could open a callback link with its own token.
    const login = controller();
    authStore.setSession({ accessToken: 'ghu_A' });
    expect(await login.handleDeepLink('kaihuman://auth/callback?access_token=evil')).toBe(false);
    expect(await login.handleDeepLink('kaihuman://auth/callback?code=x')).toBe(false);
    expect(tokenCalls()).toHaveLength(0);
    expect(authStore.token.value).toBe('ghu_A');
  });

  it('never takes a token from the callback URL, even during a sign-in', async () => {
    const login = controller();
    login.buildLoginUrl();
    expect(
      await login.handleAuthResult({
        type: 'success',
        url: 'kaihuman://auth/callback?access_token=evil',
      }),
    ).toBe('no-token');
    expect(authStore.token.value).toBeNull();
  });

  it('redeems the code once at the worker /token with the kept verifier', async () => {
    const login = controller();
    login.buildLoginUrl();
    expect(
      await login.handleAuthResult({ type: 'success', url: 'kaihuman://auth/callback?code=c1' }),
    ).toBe('signed-in');
    expect(tokenCalls()).toHaveLength(1);
    const [url, init] = tokenCalls()[0] ?? [];
    expect(String(url)).toBe('https://auth.example.com/token');
    expect(JSON.parse(String(init?.body))).toEqual({ code: 'c1', code_verifier: VERIFIER });
    expect(authStore.token.value).toBe('ghu_new');
    expect(authStore.refreshToken.value).toBe('ghr_new');

    // The same callback also arrives as a link on Android: no second redemption.
    expect(await login.handleDeepLink('kaihuman://auth/callback?code=c1')).toBe(true);
    expect(tokenCalls()).toHaveLength(1);
  });

  it('keeps the old session when the worker refuses the code', async () => {
    fetchSpy.mockImplementation(async () => Response.json({}, { status: 400 }));
    authStore.setSession({ accessToken: 'ghu_A' });
    const login = controller();
    login.buildLoginUrl();
    expect(
      await login.handleAuthResult({ type: 'success', url: 'kaihuman://auth/callback?code=c1' }),
    ).toBe('no-token');
    expect(authStore.token.value).toBe('ghu_A');
  });

  it('ignores other links and foreign schemes', async () => {
    const login = controller();
    login.buildLoginUrl();
    expect(await login.handleDeepLink('kaihuman://board')).toBe(false);
    expect(
      await login.handleAuthResult({ type: 'success', url: 'https://evil.example/?code=x' }),
    ).toBe('no-token');
    expect(tokenCalls()).toHaveLength(0);
  });

  it('treats cancel, dismiss and locked as a quiet cancel', async () => {
    for (const type of ['cancel', 'dismiss', 'locked'] as const) {
      expect(await controller().handleAuthResult({ type })).toBe('cancelled');
    }
  });
});
