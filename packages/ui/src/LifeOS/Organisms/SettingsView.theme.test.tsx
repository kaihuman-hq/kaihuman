// @vitest-environment jsdom
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@kaihuman/core', () => ({ isPushEnabled: async () => false }));

const { SettingsView } = await import('./SettingsView');

const host = document.createElement('div');
document.body.appendChild(host);
afterEach(() => act(() => render(null, host)));

const setup = (theme?: 'nexus' | 'light' | 'amethyst') => {
  const onConfigChange = vi.fn();
  const config = { dashboards: [], entries: [], theme } as never;
  act(() =>
    render(
      <SettingsView config={config} onConfigChange={onConfigChange} onClose={() => {}} />,
      host,
    ),
  );
  const buttons = () => [...host.querySelectorAll('[role="radio"]')] as HTMLButtonElement[];
  return { onConfigChange, buttons };
};

describe('SettingsView theme picker', () => {
  it('offers Light, Dark and System only', () => {
    const { buttons } = setup('nexus');
    expect(buttons().map((b) => b.textContent?.trim())).toEqual(['Light', 'Dark', 'System']);
  });

  it('marks Dark checked for a legacy amethyst config', () => {
    const { buttons } = setup('amethyst');
    expect(buttons().map((b) => b.getAttribute('aria-checked'))).toEqual([
      'false',
      'true',
      'false',
    ]);
  });

  it('marks System checked when theme is unset', () => {
    const { buttons } = setup(undefined);
    expect(buttons()[2]?.getAttribute('aria-checked')).toBe('true');
  });

  it('System clears the theme', () => {
    const { buttons, onConfigChange } = setup('light');
    act(() => buttons()[2]?.click());
    expect(onConfigChange.mock.calls[0]?.[0].theme).toBeUndefined();
  });

  it('Dark stores nexus', () => {
    const { buttons, onConfigChange } = setup(undefined);
    act(() => buttons()[1]?.click());
    expect(onConfigChange.mock.calls[0]?.[0].theme).toBe('nexus');
  });
});
