import { describe, expect, it } from 'vitest';
import { isQuickEntryPath } from './routes.js';

describe('isQuickEntryPath', () => {
  it('accepts tile files in the repo and in .kh', () => {
    for (const path of ['b.budget.csv', 'track/weight.data-collection.csv', '.kh/x.todos.md']) {
      expect(isQuickEntryPath(path), path).toBe(true);
    }
  });

  it('rejects hidden folders, traversal and unknown extensions', () => {
    // Regression (N4, L5): a link chose the file the quick-entry sheet writes to.
    for (const path of [
      '.github/workflows/x.yml',
      '.github/x.budget.csv',
      '.kh/../.github/x.budget.csv',
      'a/../b.budget.csv',
      './b.budget.csv',
      '/b.budget.csv',
      'a//b.budget.csv',
      'a\\b.budget.csv',
      '.git/config',
      'a/.hidden.budget.csv',
      'notes.txt',
      'README.md',
      '',
    ]) {
      expect(isQuickEntryPath(path), path).toBe(false);
    }
  });
});
