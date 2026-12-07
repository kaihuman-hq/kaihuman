import {
  authStore,
  configureCoreStorage,
  demoMode,
  exitDemoMode,
  InMemoryStorageAdapter,
} from '@kaihuman/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handlePendingUrl, handleUrl } from './pending-url.js';

let fetchSpy: ReturnType<typeof vi.fn>;

beforeEach(() => {
  configureCoreStorage(new InMemoryStorageAdapter());
  authStore.token.value = null;
  fetchSpy = vi.fn(async () => new Response('{}', { status: 500 }));
  vi.stubGlobal('fetch', fetchSpy);
});

afterEach(() => {
  if (demoMode.value) exitDemoMode();
  vi.unstubAllGlobals();
});

describe('handleUrl link surface', () => {
  it('never signs in from an auth-callback link', () => {
    // Regression (H2 mobile): `kaihuman://auth/callback?access_token=…` from any page or app
    // replaced the session with the attacker's account.
    const setSession = vi.spyOn(authStore, 'setSession');
    const nav = vi.fn();
    handleUrl('kaihuman://auth/callback?access_token=evil', nav, 'link');
    handleUrl('kaihuman://auth/callback?code=x', nav, 'link');
    expect(setSession).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(nav).not.toHaveBeenCalled();
    expect(authStore.token.value).toBeNull();
    setSession.mockRestore();
  });

  it('a demo link does not sign the user out', () => {
    // Regression (N5): demo mode replaced the session and the Keychain token was deleted.
    authStore.setSession({ accessToken: 'ghu_A' });
    const nav = vi.fn();
    handleUrl('kaihuman://demo', nav, 'link');
    expect(demoMode.value).toBe(false);
    expect(authStore.token.value).toBe('ghu_A');
    expect(nav).not.toHaveBeenCalled();
  });

  it('a demo link still starts demo mode when signed out', () => {
    const nav = vi.fn();
    handleUrl('kaihuman://demo', nav, 'link');
    expect(demoMode.value).toBe(true);
    expect(nav).toHaveBeenCalledWith('/dashboard');
  });

  it('a pending URL never signs in or starts demo mode', () => {
    // Regression (M9): the widget's pending URL went through the auth-callback branch.
    const nav = vi.fn();
    expect(handlePendingUrl(() => 'kaihuman://auth/callback?access_token=evil', nav)).toBe(true);
    expect(handlePendingUrl(() => 'kaihuman://demo', nav)).toBe(true);
    expect(nav).not.toHaveBeenCalled();
    expect(authStore.token.value).toBeNull();
    expect(demoMode.value).toBe(false);
    handlePendingUrl(() => 'kaihuman://quick-todo', nav);
    expect(nav).toHaveBeenCalledWith('/quick-todo');
  });
});
