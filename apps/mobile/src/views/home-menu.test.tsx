import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HomeMenu, type HomeMenuProps } from './home-menu.js';
import { WORKSPACE } from './more-view.js';

afterEach(cleanup);

const renderMenu = (over: Partial<HomeMenuProps> = {}) => {
  const props: HomeMenuProps = {
    open: true,
    onClose: vi.fn(),
    onNavigate: vi.fn(),
    bottomOffset: 56,
    ...over,
  };
  return { props, ...render(<HomeMenu {...props} />) };
};

describe('HomeMenu', () => {
  it('offers every link of the More screen', () => {
    renderMenu();
    for (const l of WORKSPACE) expect(screen.getByRole('button', { name: l.title })).toBeTruthy();
  });

  it('closes and opens the pressed link', () => {
    const { props } = renderMenu();
    fireEvent.click(screen.getByTestId('home-menu-business'));
    expect(props.onClose).toHaveBeenCalledOnce();
    expect(props.onNavigate).toHaveBeenCalledWith('/business');
  });

  it('closes on a scrim tap without navigating', () => {
    const { props } = renderMenu();
    fireEvent.click(screen.getByTestId('home-menu-scrim'));
    expect(props.onClose).toHaveBeenCalledOnce();
    expect(props.onNavigate).not.toHaveBeenCalled();
  });

  it('renders nothing while closed and unmounts after closing', () => {
    const { props, rerender } = renderMenu({ open: false });
    expect(screen.queryByTestId('home-menu')).toBeNull();
    rerender(<HomeMenu {...props} open />);
    expect(screen.getByTestId('home-menu')).toBeTruthy();
    rerender(<HomeMenu {...props} open={false} />);
    expect(screen.queryByTestId('home-menu')).toBeNull();
  });
});
