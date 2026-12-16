import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { SharedValue } from 'react-native-reanimated';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CAPTURE_ACTIONS, type QuickMenuAction } from '../screens/quick-menu.js';
import { QuickMenu, type QuickMenuProps } from './quick-menu.js';

afterEach(cleanup);

const coffee: QuickMenuAction = {
  kind: 'tap',
  id: 'tap:c.consumption.csv',
  path: 'c.consumption.csv',
  label: 'Coffee +1',
  icon: 'gauge',
  tint: 'orange',
};
const expense: QuickMenuAction = {
  kind: 'field',
  id: 'field:b.budget.csv',
  path: 'b.budget.csv',
  href: '/quick-entry?path=b.budget.csv',
  label: 'Expense',
  icon: 'wallet',
  tint: 'green',
};

const fakeProgress = () => {
  const sv = {
    value: 0,
    get: () => sv.value,
    set: (n: number) => {
      sv.value = n;
    },
  };
  return sv as unknown as SharedValue<number>;
};

const renderMenu = (over: Partial<QuickMenuProps> = {}) => {
  const props: QuickMenuProps = {
    open: true,
    capture: CAPTURE_ACTIONS,
    track: [coffee, expense],
    last: { action: coffee, caption: 'used 4× today' },
    onRun: vi.fn(),
    onClose: vi.fn(),
    bottomOffset: 49,
    progress: fakeProgress(),
    ...over,
  };
  const r = render(<QuickMenu {...props} />);
  return { props, ...r };
};

describe('QuickMenu', () => {
  it('springs the shared progress open and back closed', () => {
    const { props, rerender } = renderMenu();
    expect(props.progress.get()).toBe(1);
    rerender(<QuickMenu {...props} open={false} />);
    expect(props.progress.get()).toBe(0);
  });

  it('unmounts once the closing spring settles', () => {
    const { props, rerender } = renderMenu();
    expect(screen.getByTestId('quick-menu')).toBeTruthy();
    rerender(<QuickMenu {...props} open={false} />);
    expect(screen.queryByTestId('quick-menu')).toBeNull();
  });

  it('lists Capture and Track groups and the last action row', () => {
    renderMenu();
    expect(screen.getByText('Capture')).toBeTruthy();
    expect(screen.getByText('Track')).toBeTruthy();
    for (const l of ['Todo', 'Note', 'Log', 'Idea', 'Knowledge', 'Expense']) {
      expect(screen.getByText(l)).toBeTruthy();
    }
    expect(screen.getAllByText('Coffee +1')).toHaveLength(2);
    expect(screen.getByText('used 4× today')).toBeTruthy();
  });

  it('runs the pressed entry and the last action', () => {
    const { props } = renderMenu();
    fireEvent.click(screen.getByTestId('quick-capture:note'));
    expect(props.onRun).toHaveBeenLastCalledWith(CAPTURE_ACTIONS[1]);
    fireEvent.click(screen.getByTestId('quick-field:b.budget.csv'));
    expect(props.onRun).toHaveBeenLastCalledWith(expense);
    fireEvent.click(screen.getByTestId('quick-menu-last'));
    expect(props.onRun).toHaveBeenLastCalledWith(coffee);
  });

  it('closes on a scrim tap', () => {
    const { props } = renderMenu();
    fireEvent.click(screen.getByTestId('quick-menu-scrim'));
    expect(props.onClose).toHaveBeenCalledOnce();
  });

  it('closes from the travelling ＋ (shown as ×)', () => {
    const { props } = renderMenu();
    fireEvent.click(screen.getByTestId('quick-menu-plus'));
    expect(props.onClose).toHaveBeenCalledOnce();
  });

  it('hides the Track group without tiles and the bottom row without a last action', () => {
    renderMenu({ track: [], last: null });
    expect(screen.queryByText('Track')).toBeNull();
    expect(screen.queryByTestId('quick-menu-last')).toBeNull();
  });

  it('renders nothing while closed and unmounts after closing', () => {
    const { rerender, props } = renderMenu({ open: false });
    expect(screen.queryByTestId('quick-menu')).toBeNull();
    rerender(<QuickMenu {...props} open />);
    expect(screen.getByTestId('quick-menu')).toBeTruthy();
    rerender(<QuickMenu {...props} open={false} />);
    expect(screen.queryByTestId('quick-menu')).toBeNull();
  });
});
