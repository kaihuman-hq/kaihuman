import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MenuBackButton, menuBackFallback } from './menu-button.js';

describe('MenuBackButton', () => {
  it('gives the screens under More a way back', () => {
    const onPress = vi.fn();
    render(<MenuBackButton top={0} onPress={onPress} />);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(onPress).toHaveBeenCalledOnce();
  });

  it('falls back to the parent when there is no history', () => {
    expect(menuBackFallback(['(tabs)', 'more', 'settings'])).toBe('/more');
    expect(menuBackFallback(['(tabs)', 'more'])).toBe('/dashboard');
  });
});
