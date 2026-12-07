import { webcrypto } from 'node:crypto';
import { decrypt } from '@kaihuman/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installCryptoPolyfill } from './crypto-polyfill.js';

// Same checked-in ciphertexts as packages/core/src/utils/crypto.test.ts: the phone must open
// what the console wrote, through the pure-JS PBKDF2 path.
const V1_FIXTURE =
  'ZDFmMGRiZjlhOTRhYzJhZDVjODU0YTY4Y2E4MmI2M2M6YTg2MWMwZDA1ZTA0YTNhYTkyMDgzMmYxOjdlYTM5YzcxOGFjNjY3ODc1YjVjMWVmZTBmYWEzMzUzY2Q1NGFkYTczMDVmM2RkOGQ1MTllMDM3ZjFkYWY3YTE5YTQ2NDE2NTRiYmI=';
const KH2_FIXTURE =
  'a2gyOnBia2RmMi1zaGEyNTY6MTAwMDAwOmM4NDViNjFjNTEwMjYzMTJjMzcwMTMyNTM3M2I4NzQ5OjA1MDNmNTYyNjBjZDkwY2E5ZWFjMTU3YTpmMTQzOGMzMjM5NDQ4NDIzMWExNjYzODUyZmU5ODRiNWU2Nzk1M2NiZWI0MTgxNDMwYjgzMmI0OWFmNWRhYmEyMGM3Mjg1ZjdmMmFhMzA=';
const NFC_PASS = 'café rösti';

describe('crypto polyfill reads every file format', () => {
  beforeEach(() => {
    const g: Record<string, unknown> = {};
    installCryptoPolyfill(g, { getRandomValues: (a: Uint8Array) => webcrypto.getRandomValues(a) });
    vi.stubGlobal('window', g);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('opens a file in the original format', async () => {
    expect(await decrypt(V1_FIXTURE, 'hunter2')).toBe('v1 plain — ünïcode');
  });

  it('opens a kh2 file with the iteration count from its header', async () => {
    expect(await decrypt(KH2_FIXTURE, NFC_PASS)).toBe('kh2 plain — ünïcode');
  });

  it('opens a kh2 file from the NFD form of the passphrase', async () => {
    expect(await decrypt(KH2_FIXTURE, NFC_PASS.normalize('NFD'))).toBe('kh2 plain — ünïcode');
  });

  it('rejects a wrong passphrase', async () => {
    await expect(decrypt(KH2_FIXTURE, 'nope')).rejects.toThrow();
  });
});
