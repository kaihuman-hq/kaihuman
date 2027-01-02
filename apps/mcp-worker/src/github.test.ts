import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RepoFiles } from './github.js';
import { FakeGithub } from './testing/fake-github.js';

let github: FakeGithub;
let files: RepoFiles;
beforeEach(() => {
  github = new FakeGithub({ 'a b/ü.txt': 'one\n' });
  vi.stubGlobal('fetch', github.fetch);
  files = new RepoFiles('ghu_x', github.repo, 'main', async () => {});
});
afterEach(() => vi.unstubAllGlobals());

describe('RepoFiles.update', () => {
  it('keeps what another device saved in between', async () => {
    github.beforeWrite = () => {
      github.beforeWrite = undefined;
      github.files.set('a b/ü.txt', 'one\nother device\n');
    };
    await files.update('a b/ü.txt', 'm', (text) => `${text}mine ✓\n`);
    expect(github.files.get('a b/ü.txt')).toBe('one\nother device\nmine ✓\n');
    expect(github.commits).toHaveLength(1);
  });

  it('reads a file someone created while it was creating it', async () => {
    github.beforeWrite = () => {
      github.beforeWrite = undefined;
      github.files.set('new.txt', 'theirs\n');
    };
    await files.update('new.txt', 'm', (text) => `${text ?? ''}mine\n`);
    expect(github.files.get('new.txt')).toBe('theirs\nmine\n');
  });

  it('gives up without saving when the file never stops changing', async () => {
    let n = 0;
    github.beforeWrite = () => github.files.set('a b/ü.txt', `${n++}`);
    await expect(files.update('a b/ü.txt', 'm', (t) => `${t}x`)).rejects.toThrow('keeps changing');
    expect(github.commits).toEqual([]);
  });

  it('does not commit an unchanged file', async () => {
    expect(await files.update('a b/ü.txt', 'm', (t) => t ?? '')).toEqual({ commit: null });
    expect(github.commits).toEqual([]);
  });

  it('does not take a large file for an empty one', async () => {
    github.inlineLimit = 2;
    await files.update('a b/ü.txt', 'm', (text) => `${text}two\n`);
    expect(github.files.get('a b/ü.txt')).toBe('one\ntwo\n');
  });

  it('asks to reconnect when GitHub no longer accepts the token', async () => {
    const ended = new RepoFiles('revoked', github.repo, 'main');
    await expect(ended.read('x')).rejects.toThrow('Reconnect');
  });
});
