import { describe, expect, it } from 'vitest';
import { DEFAULT_NOTIFICATION_SETTINGS } from './planner.js';
import { mergeSettings } from './settings.js';

describe('hideTodoText setting', () => {
  it('is off by default', () => {
    expect(DEFAULT_NOTIFICATION_SETTINGS.hideTodoText).toBe(false);
  });

  it('keeps the default when the stored file predates it', () => {
    expect(mergeSettings(DEFAULT_NOTIFICATION_SETTINGS, { enabled: true }).hideTodoText).toBe(
      false,
    );
  });

  it('merges a stored boolean and ignores other types', () => {
    expect(mergeSettings(DEFAULT_NOTIFICATION_SETTINGS, { hideTodoText: true }).hideTodoText).toBe(
      true,
    );
    expect(mergeSettings(DEFAULT_NOTIFICATION_SETTINGS, { hideTodoText: 'yes' }).hideTodoText).toBe(
      false,
    );
  });
});
