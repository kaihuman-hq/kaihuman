// @vitest-environment jsdom
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { remoteConfig, tree, user } = vi.hoisted(() => ({
  remoteConfig: { value: null as unknown },
  tree: { value: [] as { path: string; type: string }[] },
  user: { value: null as unknown },
}));

vi.mock('@kaihuman/core', async () => {
  const { signal: s } = await import('@preact/signals');
  return {
    aiStore: { isConnected: s(false), togglePanel: () => {} },
    navigationStore: {
      desktopDrawerOpen: s(false),
      desktopDrawerMode: s('MENU'),
      activeTab: s('HOME'),
      moreSheetOpen: s(false),
      sheetMode: s('MENU'),
    },
    layoutStore: { remoteConfig, activeDashboardId: s<string | null>(null) },
    githubFileStore: { tree, unsyncedCount: s(0) },
    authStore: { user },
    githubProfileStore: { currentRepo: s(null) },
  };
});

const { StatusBar } = await import('./StatusBar');

const host = document.createElement('div');
document.body.appendChild(host);
const dashboards = [
  { id: 'a', name: 'Home' },
  { id: 'b', name: 'Focus' },
];

const setRoute = (path: string) => window.history.pushState({}, '', path);

const labels = () =>
  [...host.querySelectorAll('nav button')].map((b) => b.textContent?.trim()).filter(Boolean);

afterEach(() => {
  act(() => render(null, host));
  remoteConfig.value = null;
  tree.value = [];
  user.value = null;
});

const setup = () => {
  tree.value = [{ path: '.kh/business/business.yaml', type: 'blob' }];
  user.value = { id: 1, login: 'kai', name: 'Kai', avatar_url: '' };
  remoteConfig.value = {
    dashboards: [
      { id: 'a', name: 'Home' },
      { id: 'b', name: 'Focus' },
    ],
  };
};

describe('StatusBar sidebar', () => {
  it('shows the same destinations with no props as with dashboard props', () => {
    setup();
    setRoute('/');
    act(() => render(<StatusBar />, host));
    const bare = labels();
    act(() => render(null, host));
    act(() =>
      render(
        <StatusBar
          workspaces={dashboards}
          currentWorkspace={dashboards[0]}
          currentRepository={{ id: '1', name: 'kai/life' }}
          repositories={[{ id: '1', name: 'kai/life' }]}
        />,
        host,
      ),
    );
    const full = labels();
    expect(bare).toContain('Business');
    expect(host.textContent).toContain('Dashboards');
    expect(bare.filter((l) => l !== 'kai/life' && !/^Kai/.test(l ?? ''))).toEqual(
      full.filter((l) => l !== 'kai/life' && !/^Kai/.test(l ?? '')),
    );
    expect(host.textContent).toContain('Kai');
    expect(host.textContent).not.toContain('New file');
  });

  it.each(['/', '/board'])('marks exactly one item current on %s', (path) => {
    setup();
    setRoute(path);
    act(() => render(<StatusBar workspaces={dashboards} currentWorkspace={dashboards[0]} />, host));
    const current = host.querySelectorAll('[aria-current="page"]');
    expect(current).toHaveLength(1);
  });

  it('follows currentPath over the stale URL', () => {
    setup();
    setRoute('/');
    act(() =>
      render(
        <StatusBar workspaces={dashboards} currentWorkspace={dashboards[0]} currentPath="/files" />,
        host,
      ),
    );
    const current = [...host.querySelectorAll('[aria-current="page"]')];
    expect(current).toHaveLength(1);
    expect(current[0]?.textContent).toContain('Files');
  });

  it('never renders a bare ~ breadcrumb', () => {
    setup();
    act(() => render(<StatusBar />, host));
    const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) expect(walker.currentNode.textContent?.trim()).not.toBe('~');
  });

  it('keeps the closed menu float out of reach', () => {
    setup();
    act(() => render(<StatusBar menuItems={[{ label: 'Files' }]} />, host));
    const float = host.querySelector('[data-menu-float]');
    expect(float?.getAttribute('aria-hidden')).toBe('true');
    expect(float?.hasAttribute('inert')).toBe(true);
  });
});
