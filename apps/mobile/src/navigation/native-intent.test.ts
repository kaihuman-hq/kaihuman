import { describe, expect, it } from 'vitest';
import { redirectSystemPath } from './native-intent.js';

describe('redirectSystemPath', () => {
  it('maps external links through the deep-link allowlist', () => {
    expect(redirectSystemPath({ path: 'kaihuman://quick-todo?text=milk', initial: false })).toBe(
      '/quick-todo?text=milk',
    );
    expect(redirectSystemPath({ path: 'kaihuman://board?item=x', initial: true })).toBe(
      '/board?item=x',
    );
    expect(redirectSystemPath({ path: '/search?q=a', initial: false })).toBe('/search?q=a');
  });

  it('does not let a link open a route file the allowlist does not name', () => {
    // Regression (N4): every expo-router file was a deep link, so this opened a capture sheet that
    // wrote to the link-chosen file.
    for (const path of [
      'kaihuman://quick-entry?path=.github/workflows/x.yml',
      '/quick-entry?path=.github/workflows/x.yml',
      'kaihuman://settings',
      'kaihuman://files',
      'https://evil.example/quick-entry',
      'not a url',
    ]) {
      expect(redirectSystemPath({ path, initial: false }), path).toBe('/');
    }
  });

  it('sends an auth callback and the demo link to screens that do not act on them', () => {
    expect(
      redirectSystemPath({ path: 'kaihuman://auth/callback?access_token=evil', initial: false }),
    ).toBe('/');
    expect(redirectSystemPath({ path: 'kaihuman://demo', initial: false })).toBe('/dashboard');
  });
});
