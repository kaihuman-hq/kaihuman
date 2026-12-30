import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { homeRequests } from '../screens/dashboards.js';
import { AppTabBar, type AppTabBarProps } from './app-tab-bar.js';

afterEach(cleanup);

const names = ['dashboard', 'board', 'capture', 'tasks', 'ideas', 'more'];
const titles: Record<string, string> = {
  dashboard: 'Today',
  board: 'Board',
  capture: 'Capture',
  tasks: 'Tasks',
  ideas: 'Ideas',
  more: 'More',
};

const renderBar = (over: Partial<AppTabBarProps> = {}) => {
  const props = {
    state: { index: 0, routes: names.map((name) => ({ key: `${name}-k`, name })) },
    descriptors: Object.fromEntries(
      names.map((n) => [`${n}-k`, { options: { title: titles[n] } }]),
    ),
    navigateToTab: vi.fn(),
    insets: { top: 0, right: 0, bottom: 0, left: 0 },
    menuOpen: false,
    searchActive: false,
    onOpenSearch: vi.fn(),
    onToggleMenu: vi.fn(),
    onCloseMenu: vi.fn(),
    onRepeatLast: vi.fn(),
    homeMenuOpen: false,
    onOpenHomeMenu: vi.fn(),
    onCloseHomeMenu: vi.fn(),
    ...over,
  } as unknown as AppTabBarProps;
  render(<AppTabBar {...props} />);
  return props;
};

/** Holds the button long enough for react-native-web to fire onLongPress. */
const longPress = (el: HTMLElement) => {
  vi.useFakeTimers();
  fireEvent.mouseDown(el, { button: 0, buttons: 1, clientX: 5, clientY: 5 });
  vi.advanceTimersByTime(1000);
  fireEvent.mouseUp(el, { button: 0, clientX: 5, clientY: 5 });
  vi.useRealTimers();
};

describe('AppTabBar', () => {
  it('draws one row: Home, the search pill and ＋; Board, Ideas and the rest moved to More', () => {
    renderBar();
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((s) => s.getAttribute('data-testid'))).toEqual(['tab-dashboard']);
    expect(screen.getByRole('tab', { name: 'Today' })).toBeTruthy();
    expect(screen.getByTestId('search-pill')).toBeTruthy();
    expect(screen.getByTestId('tab-plus')).toBeTruthy();
    for (const hidden of ['board', 'ideas', 'capture', 'tasks', 'more']) {
      expect(screen.queryByTestId(`tab-${hidden}`)).toBeNull();
    }
    // Icon-only: the label is an accessibility name, not text.
    expect(screen.queryByText('Today')).toBeNull();
  });

  it('goes home and closes an open menu first', () => {
    const p = renderBar({
      menuOpen: true,
      state: { index: 1, routes: names.map((name) => ({ key: `${name}-k`, name })) },
    } as never);
    fireEvent.click(screen.getByTestId('tab-dashboard'));
    expect(p.onCloseMenu).toHaveBeenCalledOnce();
    expect(p.navigateToTab).toHaveBeenCalledWith('dashboard-k');
  });

  it('opens search from the permanent pill without a tab route', () => {
    const p = renderBar();
    expect(screen.getByText('Search')).toBeTruthy();
    fireEvent.click(screen.getByTestId('search-pill'));
    expect(p.onOpenSearch).toHaveBeenCalledOnce();
    expect(p.navigateToTab).not.toHaveBeenCalled();
  });

  it('leaves the whole bar out where the screen has its own search field', () => {
    renderBar({ pill: false });
    expect(screen.queryByTestId('search-pill')).toBeNull();
    expect(screen.queryByTestId('tab-plus')).toBeNull();
    expect(screen.queryByTestId('tab-dashboard')).toBeNull();
  });

  it('opens the quick menu on tap and reads as a close control while open', () => {
    const p = renderBar();
    fireEvent.click(screen.getByTestId('tab-plus'));
    expect(p.onToggleMenu).toHaveBeenCalledOnce();
    cleanup();
    renderBar({ menuOpen: true });
    expect(screen.getByLabelText('Close quick menu')).toBeTruthy();
  });

  it('repeats the last action on long-press', () => {
    const p = renderBar();
    longPress(screen.getByTestId('tab-plus'));
    expect(p.onRepeatLast).toHaveBeenCalledOnce();
    expect(p.onToggleMenu).not.toHaveBeenCalled();
  });

  it('asks for the first dashboard on every Home tap, also when Home is focused', () => {
    const p = renderBar();
    const before = homeRequests.value;
    fireEvent.click(screen.getByTestId('tab-dashboard'));
    expect(homeRequests.value).toBe(before + 1);
    expect(p.navigateToTab).toHaveBeenCalledWith('dashboard-k');
  });

  it('opens the More links on a long-press of Home, without going home', () => {
    const p = renderBar({ menuOpen: true });
    longPress(screen.getByTestId('tab-dashboard'));
    expect(p.onOpenHomeMenu).toHaveBeenCalledOnce();
    expect(p.onCloseMenu).toHaveBeenCalledOnce();
    expect(p.navigateToTab).not.toHaveBeenCalled();
  });

  it('closes the home menu from Home, search and ＋', () => {
    const p = renderBar({ homeMenuOpen: true });
    for (const id of ['tab-dashboard', 'search-pill', 'tab-plus'])
      fireEvent.click(screen.getByTestId(id));
    expect(p.onCloseHomeMenu).toHaveBeenCalledTimes(3);
  });
});
