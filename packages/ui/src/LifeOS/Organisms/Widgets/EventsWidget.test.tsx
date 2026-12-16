// @vitest-environment jsdom
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EventsWidget } from './EventsWidget';

const host = document.createElement('div');
document.body.appendChild(host);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 8, 23, 10, 30));
});
afterEach(() => {
  act(() => render(null, host));
  vi.useRealTimers();
});

describe('EventsWidget', () => {
  it('shows countdown labels in sentence case', () => {
    const content = [
      'name;type;start iso date;end iso date',
      'Offsite;general;2026-09-27;2026-09-28',
    ].join('\n');
    act(() => render(<EventsWidget content={content} mode="SMALL" />, host));
    expect(host.textContent).toContain('In 4 days');
    expect(host.textContent).not.toContain('IN 4 DAYS');
  });
});
