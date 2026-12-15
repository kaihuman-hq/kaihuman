import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_NOTIFICATION_SETTINGS } from './planner.js';

const sync = vi.hoisted(() =>
  vi.fn(async (..._args: unknown[]) => ({ scheduled: 0, cancelled: 0, kept: 0 })),
);

const badge = vi.hoisted(() => vi.fn(async (_n: number) => true));

vi.mock('expo-notifications', () => ({
  setBadgeCountAsync: badge,
  getPermissionsAsync: async () => ({ granted: true, canAskAgain: true }),
  SchedulableTriggerInputTypes: { DATE: 'date' },
  AndroidImportance: { HIGH: 4 },
}));
vi.mock('react-native', () => ({ Platform: { OS: 'ios' }, Linking: {} }));
vi.mock('../adapters/widget-bridge.js', () => ({
  currentSnapshot: () => ({
    items: [
      { status: 'backlog', dueDate: '2000-01-01' },
      { status: 'in-progress', dueDate: '2000-01-02' },
      { status: 'backlog', dueDate: '2999-01-01' },
    ],
    milestones: [],
    timeZone: 'UTC',
  }),
  SNAPSHOT_DEBOUNCE_MS: 0,
  snapshotPaths: {},
}));
vi.mock('../sync/content-change.js', () => ({ watchContent: vi.fn() }));
vi.mock('./responses.js', () => ({ handleResponse: vi.fn() }));
vi.mock('./scheduler.js', () => ({
  CHANNEL_ID: 'reminders',
  TODO_CATEGORY: 'kh-todo',
  cancelAllOwned: vi.fn(),
  syncScheduled: sync,
}));

const { notificationSettings, rescheduleNotifications } = await import('./index.js');

describe('rescheduleNotifications', () => {
  beforeEach(() => sync.mockClear());

  it.each([true, false])('passes hideTodoText=%s to the scheduler', async (hideTodoText) => {
    notificationSettings.value = { ...DEFAULT_NOTIFICATION_SETTINGS, enabled: true, hideTodoText };
    await rescheduleNotifications();
    expect(sync).toHaveBeenCalledTimes(1);
    expect(sync.mock.calls[0]?.[3]).toEqual({ hideTodoText });
  });

  it('sets the badge to the due-todo count, and clears it when disabled', async () => {
    badge.mockClear();
    notificationSettings.value = { ...DEFAULT_NOTIFICATION_SETTINGS, enabled: true };
    await rescheduleNotifications();
    expect(badge).toHaveBeenLastCalledWith(2);
    notificationSettings.value = { ...DEFAULT_NOTIFICATION_SETTINGS, enabled: false };
    await rescheduleNotifications();
    expect(badge).toHaveBeenLastCalledWith(0);
  });
});
