import { authStore, demoMode } from '@kaihuman/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signOut } from './sign-out.js';

vi.mock('expo-constants', () => ({ default: { expoConfig: null } }));

describe('signOut', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
    demoMode.value = false;
  });
  afterEach(() => vi.unstubAllGlobals());

  it('revokes through the worker /logout and clears the session', () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    authStore.token.value = 'gho_abc';
    // Setting a token makes the store fetch the profile; only the revoke call matters here.
    fetchMock.mockClear();
    signOut();
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://auth.kaihuman.com/logout');
    expect(authStore.token.value).toBeNull();
  });

  it('still signs out when the network is down', async () => {
    fetchMock.mockRejectedValue(new Error('offline'));
    authStore.token.value = 'gho_abc';
    expect(() => signOut()).not.toThrow();
    expect(authStore.token.value).toBeNull();
    await Promise.resolve();
  });

  it('still signs out when fetch throws synchronously', () => {
    fetchMock.mockImplementation(() => {
      throw new Error('boom');
    });
    authStore.token.value = 'gho_abc';
    expect(() => signOut()).not.toThrow();
    expect(authStore.token.value).toBeNull();
  });
});
