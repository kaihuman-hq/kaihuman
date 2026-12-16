// @vitest-environment jsdom
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { PriorityBadge } from './TodoMarks';

describe('PriorityBadge', () => {
  it('shows the bangs as a labelled button and cycles on click', () => {
    const host = document.createElement('div');
    const onCycle = vi.fn();
    act(() => render(<PriorityBadge priority="super-high" onCycle={onCycle} />, host));
    const button = host.querySelector('button') as HTMLButtonElement;
    expect(button.textContent).toBe('!!');
    expect(button.getAttribute('aria-label')).toMatch(/super high priority/i);
    expect(button.dataset.priority).toBe('super-high');
    act(() => button.click());
    expect(onCycle).toHaveBeenCalledOnce();
  });

  it('marks an unset priority so it can be found but stays quiet', () => {
    const host = document.createElement('div');
    act(() => render(<PriorityBadge onCycle={() => {}} />, host));
    expect((host.querySelector('button') as HTMLButtonElement).dataset.priority).toBe('none');
  });
});
