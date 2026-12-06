import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-constants', () => ({ default: { expoConfig: null } }));
vi.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK: 'after-first-unlock',
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 'after-first-unlock-this-device-only',
}));

const { secureOptions } = await import('./secure-options.js');

describe('secureOptions', () => {
  it('keeps the token on this device: no iCloud Keychain sync, no backup restore elsewhere', () => {
    expect(secureOptions.keychainAccessible).toBe('after-first-unlock-this-device-only');
  });
});
