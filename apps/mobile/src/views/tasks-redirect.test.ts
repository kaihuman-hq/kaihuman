import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const app = (f: string) =>
  readFileSync(fileURLToPath(new URL(`../../app/${f}`, import.meta.url)), 'utf8');

describe('/tasks route', () => {
  it('redirects to the Board hub in Tasks mode', () => {
    const src = app('(tabs)/tasks/index.tsx');
    expect(src).toContain('<Redirect href="/board?mode=tasks" />');
  });

  it('reads the mode param on the Board route, defaulting to streams', () => {
    expect(app('(tabs)/board/index.tsx')).toContain('parseBoardMode(params.mode)');
  });
});
