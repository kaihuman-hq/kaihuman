import { configureCoreStorage, getCoreStorage, InMemoryStorageAdapter } from '@kaihuman/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type CacheFs,
  createFileKeyValueDriver,
  createFileRecordDriver,
  createSecureKeyValueDriver,
  flushUiMemory,
  installPersistentStorage,
} from './persistent-storage.js';

const fakeFs = (files = new Map<string, string>()): CacheFs & { files: Map<string, string> } => ({
  files,
  readSync: (p) => files.get(p) ?? null,
  writeSync: (p, t) => void files.set(p, t),
  read: async (p) => files.get(p) ?? null,
  write: async (p, t) => void files.set(p, t),
  remove: async (p) => void files.delete(p),
  list: async (dir) =>
    [...files.keys()].filter((k) => k.startsWith(`${dir}/`)).map((k) => k.slice(dir.length + 1)),
});

beforeEach(() => {
  configureCoreStorage(new InMemoryStorageAdapter());
});

describe('record driver', () => {
  it('writes one encoded JSON file per record and reads it back', async () => {
    const fs = fakeFs();
    const d = createFileRecordDriver(fs);
    await d.put('files', 'o/r:notes/a b.md', { content: 'x' });
    expect([...fs.files.keys()]).toEqual(['files/o%2Fr%3Anotes%2Fa%20b.md.json']);
    expect(await d.get('files', 'o/r:notes/a b.md')).toEqual({ content: 'x' });
    expect(await d.get('files', 'missing')).toBeUndefined();
  });

  it('lists a store, ignoring other stores and corrupt files, and deletes', async () => {
    const fs = fakeFs();
    const d = createFileRecordDriver(fs);
    await d.put('files', 'a', 1);
    await d.put('files', 'b', 2);
    await d.put('trees', 'c', 3);
    fs.files.set('files/bad.json', '{nope');
    expect((await d.list<number>('files')).sort()).toEqual([1, 2]);
    await d.delete('files', 'a');
    expect(await d.list('files')).toEqual([2]);
  });

  it('rejects a listing when a record cannot be read, so it is not taken for absent', async () => {
    const fs = fakeFs();
    const d = createFileRecordDriver(fs);
    await d.put('files', 'a', 1);
    await d.put('files', 'b', 2);
    const read = fs.read;
    fs.read = async (p) => {
      if (p.endsWith('/b.json')) throw new Error('protected until first unlock');
      return read(p);
    };
    await expect(d.list('files')).rejects.toThrow('protected');
  });

  it('keeps the offline mutation queue in its own folder', async () => {
    const fs = fakeFs();
    const d = createFileRecordDriver(fs);
    await d.put('mutations', 'm1', { id: 'm1' });
    expect(await d.list('mutations')).toEqual([{ id: 'm1' }]);
    expect(await d.list('files')).toEqual([]);
  });
});

describe('key/value driver', () => {
  it('is readable synchronously, persisted on write, and reloaded by a new driver', () => {
    const fs = fakeFs();
    const kv = createFileKeyValueDriver(fs);
    expect(kv.get('k')).toBeNull();
    kv.set('k', 'v');
    expect(kv.get('k')).toBe('v');
    expect(createFileKeyValueDriver(fs).get('k')).toBe('v');
    kv.remove('k');
    expect(createFileKeyValueDriver(fs).get('k')).toBeNull();
  });

  it('survives a corrupt file and sets it aside instead of losing it', () => {
    const fs = fakeFs(new Map([['kv.json', '{nope']]));
    const kv = createFileKeyValueDriver(fs);
    expect(kv.get('k')).toBeNull();
    expect(fs.files.get('kv.json.corrupt')).toBe('{nope');
  });

  it('writes the backup before the main file, so one copy is always whole', () => {
    const order: string[] = [];
    const fs = fakeFs();
    const write = fs.writeSync;
    fs.writeSync = (p, t) => {
      order.push(p);
      write(p, t);
    };
    createFileKeyValueDriver(fs).set('k', 'v');
    expect(order).toEqual(['kv.json.bak', 'kv.json']);
    expect(fs.files.get('kv.json.bak')).toBe(fs.files.get('kv.json'));
  });

  it.each([
    ['truncated', '{"lifeos_current_repo":"{\\"full'],
    ['empty', ''],
  ])('recovers from the backup when kv.json is %s (crash mid-write)', (_, torn) => {
    const good = JSON.stringify({ lifeos_current_repo: '"o/r"', kh_mobile_dashboard: 'finance' });
    const fs = fakeFs(
      new Map([
        ['kv.json', torn],
        ['kv.json.bak', good],
      ]),
    );
    const kv = createFileKeyValueDriver(fs);
    expect(kv.get('lifeos_current_repo')).toBe('"o/r"');
    expect(kv.get('kh_mobile_dashboard')).toBe('finance');
    expect(fs.files.get('kv.json')).toBe(good);
  });

  it('does not rewrite the file when a value is unchanged', () => {
    const fs = fakeFs();
    const kv = createFileKeyValueDriver(fs);
    kv.set('k', 'v');
    const spy = vi.spyOn(fs, 'writeSync');
    kv.set('k', 'v');
    kv.remove('missing');
    expect(spy).not.toHaveBeenCalled();
  });

  it('writes nothing for the session when the file cannot be read', () => {
    const fs = fakeFs(new Map([['kv.json', '{"k":"v"}']]));
    fs.readSync = () => {
      throw new Error('protected data unavailable');
    };
    const kv = createFileKeyValueDriver(fs);
    kv.set('other', 'x');
    expect(kv.get('other')).toBe('x');
    expect(fs.files.get('kv.json')).toBe('{"k":"v"}');
  });
});

describe('installPersistentStorage', () => {
  it('does nothing without a file system', () => {
    const before = getCoreStorage();
    expect(installPersistentStorage(null)).toBe(false);
    expect(getCoreStorage()).toBe(before);
  });

  it('keeps the token and remembered passwords out of the kv file', () => {
    const fs = fakeFs();
    installPersistentStorage(fs);
    const storage = getCoreStorage();
    storage.setItem('lifeos_gh_token', 'secret');
    storage.setItem('kaihuman_saved_passwords', '{"a":"pw"}');
    storage.setItem('other', 'x');
    expect(storage.getItem('lifeos_gh_token')).toBe('secret');
    const kvFile = fs.files.get('kv.json') ?? '';
    expect(kvFile).not.toContain('secret');
    expect(kvFile).not.toContain('pw');
    expect(kvFile).toContain('other');
  });

  it('persists records through the installed adapter', async () => {
    const fs = fakeFs();
    installPersistentStorage(fs);
    await getCoreStorage().putRecord('files', 'o/r:a.md', { content: 'hi', dirty: true });
    const again = createFileRecordDriver(fs);
    expect(await again.get('files', 'o/r:a.md')).toEqual({ content: 'hi', dirty: true });
  });
});

describe('secure driver', () => {
  const keychain = (entries: [string, string][] = []) => {
    const items = new Map(entries);
    return {
      items,
      getItem: vi.fn((k: string) => items.get(k) ?? null),
      setItem: vi.fn((k: string, v: string) => void items.set(k, v)),
      deleteItemAsync: vi.fn(async (k: string) => void items.delete(k)),
    };
  };

  it('maps core keys onto the characters SecureStore accepts', () => {
    const api = keychain();
    const driver = createSecureKeyValueDriver(api);
    driver.set('record:auth:token', '"t"');
    expect(api.items.get('record_auth_token')).toBe('"t"');
    expect(createSecureKeyValueDriver(api).get('record:auth:token')).toBe('"t"');
  });

  it('reads deletes back as missing before the async delete lands', () => {
    const api = keychain([['lifeos_gh_token', 't']]);
    const driver = createSecureKeyValueDriver(api);
    driver.remove('lifeos_gh_token');
    expect(driver.get('lifeos_gh_token')).toBeNull();
    expect(api.deleteItemAsync).toHaveBeenCalledWith('lifeos_gh_token');
  });

  it('deletes nothing after a locked-device read failure', () => {
    const api = keychain([['lifeos_gh_token', 't']]);
    api.getItem.mockImplementation(() => {
      throw new Error('locked');
    });
    const driver = createSecureKeyValueDriver(api);
    expect(driver.get('lifeos_gh_token')).toBeNull();
    driver.remove('lifeos_gh_token');
    expect(api.deleteItemAsync).not.toHaveBeenCalled();
    expect(api.items.get('lifeos_gh_token')).toBe('t');
  });

  it('reads the real value once the device unlocks, even after a remove while locked', () => {
    // Regression: the remove cached null, so the token stayed "missing" for the whole session.
    const api = keychain([
      ['lifeos_gh_token', 't'],
      ['record_auth_refresh', 'r'],
    ]);
    const readable = api.getItem.getMockImplementation();
    api.getItem.mockImplementation((key: string) => {
      if (key === 'lifeos_gh_token') throw new Error('locked');
      return readable?.(key) ?? null;
    });
    const driver = createSecureKeyValueDriver(api);
    expect(driver.get('lifeos_gh_token')).toBeNull();
    // Another item (AFTER_FIRST_UNLOCK) reads fine; that must not allow deleting this one.
    expect(driver.get('record:auth:refresh')).toBe('r');
    driver.remove('lifeos_gh_token');
    expect(api.deleteItemAsync).not.toHaveBeenCalled();
    api.getItem.mockImplementation((key: string) => readable?.(key) ?? null);
    expect(driver.get('lifeos_gh_token')).toBe('t');
    driver.remove('lifeos_gh_token');
    expect(api.deleteItemAsync).toHaveBeenCalledWith('lifeos_gh_token');
  });

  it('keeps auth records in the secure driver, not the files', async () => {
    const fs = fakeFs();
    const api = keychain();
    installPersistentStorage(fs, createSecureKeyValueDriver(api));
    await getCoreStorage().putRecord('auth', 'token', 'ghp_x');
    expect([...fs.files.values()].join('')).not.toContain('ghp_x');
    expect(api.items.get('record_auth_token')).toBe('"ghp_x"');
  });
});

describe('UI-memory keys', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('coalesces 10 sets into one backup+main write after 250 ms, readable at once', () => {
    const fs = fakeFs();
    const spy = vi.spyOn(fs, 'writeSync');
    const kv = createFileKeyValueDriver(fs);
    for (let i = 0; i < 10; i++) kv.set('kh_mobile_dashboard', String(i));
    expect(kv.get('kh_mobile_dashboard')).toBe('9');
    expect(spy).not.toHaveBeenCalled();
    vi.advanceTimersByTime(250);
    expect(spy.mock.calls.map((c) => c[0])).toEqual(['kv.json.bak', 'kv.json']);
    expect(createFileKeyValueDriver(fs).get('kh_mobile_dashboard')).toBe('9');
  });

  it('delays dotted keys too, and removes', () => {
    const fs = fakeFs();
    const kv = createFileKeyValueDriver(fs);
    kv.set('kh.mobile.recent', 'a');
    expect(fs.files.size).toBe(0);
    vi.advanceTimersByTime(250);
    kv.remove('kh.mobile.recent');
    expect(createFileKeyValueDriver(fs).get('kh.mobile.recent')).toBe('a');
    vi.advanceTimersByTime(250);
    expect(createFileKeyValueDriver(fs).get('kh.mobile.recent')).toBeNull();
  });

  it('writes other keys in the same tick, with any pending UI value', () => {
    const fs = fakeFs();
    const kv = createFileKeyValueDriver(fs);
    kv.set('kh_mobile_dashboard', 'x');
    kv.set('lifeos_current_repo', '"o/r"');
    expect(JSON.parse(fs.files.get('kv.json') ?? '{}')).toEqual({
      kh_mobile_dashboard: 'x',
      lifeos_current_repo: '"o/r"',
    });
  });

  it('flushes a pending write when the app goes to the background', () => {
    const fs = fakeFs();
    installPersistentStorage(fs);
    getCoreStorage().setItem('kh_mobile_quick_usage', '3');
    expect(fs.files.size).toBe(0);
    flushUiMemory();
    expect(JSON.parse(fs.files.get('kv.json') ?? '{}')).toEqual({ kh_mobile_quick_usage: '3' });
  });
});
