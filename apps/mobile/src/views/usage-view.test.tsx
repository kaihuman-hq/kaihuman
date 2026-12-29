import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { addSample, emptyLog, recordFrame, recordOpen } from '../usage/usage-core.js';
import { SettingsView } from './settings-view.js';
import { UsageView } from './usage-view.js';

afterEach(cleanup);

const T0 = Date.UTC(2026, 11, 20);
const context = { now: T0 + 86_400_000, platform: 'ios 26', appVersion: '1.0.0' };

function log() {
  const l = emptyLog(T0);
  l.starts = 2;
  addSample(l.startup, 700);
  recordOpen(l, 'board › streams');
  recordFrame(l, 'board › streams', 80);
  return l;
}

describe('Settings → Usage report', () => {
  it('is linked from Settings', () => {
    const onNavigate = vi.fn();
    render(
      <SettingsView
        onNavigate={onNavigate}
        sync={{ running: false, result: null, syncNow: vi.fn() }}
      />,
    );
    fireEvent.click(screen.getByTestId('settings-usage'));
    expect(onNavigate).toHaveBeenLastCalledWith('/more/usage');
  });

  it('shows the views and shares, copies and resets the report', async () => {
    const onShare = vi.fn();
    const onCopy = vi.fn(async () => undefined);
    const onReset = vi.fn();
    render(
      <UsageView
        log={log()}
        context={context}
        onShare={onShare}
        onCopy={onCopy}
        onReset={onReset}
      />,
    );
    expect(screen.getByTestId('usage-row-board › streams')).toBeTruthy();
    expect(screen.getByText('80 ms')).toBeTruthy();
    fireEvent.click(screen.getByTestId('usage-share'));
    expect(onShare.mock.calls[0]?.[0]).toContain('| board › streams | 1 |');
    fireEvent.click(screen.getByTestId('usage-copy'));
    await waitFor(() => expect(screen.getByText('Copied')).toBeTruthy());
    fireEvent.click(screen.getByTestId('usage-reset'));
    expect(onReset).toHaveBeenCalled();
  });
});
