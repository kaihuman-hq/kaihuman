// @vitest-environment jsdom
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@kaihuman/core', () => ({ aiStore: {}, navigationStore: {} }));

const { DashboardsNav } = await import('./StatusBar');

const host = document.createElement('div');
document.body.appendChild(host);
const dashboards = [
  { id: 'a', name: 'Home' },
  { id: 'b', name: 'Focus' },
];

afterEach(() => act(() => render(null, host)));

describe('DashboardsNav', () => {
  it('renders nothing without dashboards', () => {
    act(() => render(<DashboardsNav workspaces={[]} />, host));
    expect(host.innerHTML).toBe('');
  });

  it('renders one item per dashboard and marks the current one', () => {
    act(() =>
      render(<DashboardsNav workspaces={dashboards} currentWorkspace={dashboards[1]} />, host),
    );
    expect(host.textContent).toContain('Dashboards');
    const items = host.querySelectorAll('button');
    expect(items).toHaveLength(2);
    expect(items[0]?.hasAttribute('data-active')).toBe(false);
    expect(items[1]?.getAttribute('aria-current')).toBe('true');
  });

  it('calls onSelectWorkspace with the clicked dashboard', () => {
    const onSelect = vi.fn();
    act(() => render(<DashboardsNav workspaces={dashboards} onSelectWorkspace={onSelect} />, host));
    act(() => (host.querySelectorAll('button')[1] as HTMLButtonElement).click());
    expect(onSelect).toHaveBeenCalledWith(dashboards[1]);
  });
});
