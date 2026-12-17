import { render } from 'preact';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ToneChip } from './StatusChips';

let host: HTMLElement;
beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
});
afterEach(() => {
  render(null, host);
  host.remove();
});

const kindOf = (label: string, tone: 'bad' | 'warn' | 'good' | 'new' | 'plain') => {
  render(<ToneChip label={label} tone={tone} />, host);
  return host.querySelector('[data-kind]')?.getAttribute('data-kind');
};

describe('ToneChip', () => {
  it.each(['CI ✗', 'CI failing', 'checks failed', 'overdue'])('warns for %s', (label) => {
    expect(kindOf(label, 'bad')).toBe('chip-warn');
  });

  it.each([
    'changes requested',
    'conflict',
    'no access',
    'not found',
  ])('keeps %s neutral with a bad dot', (label) => {
    expect(kindOf(label, 'bad')).toBe('chip-neutral');
    expect(host.querySelector('[data-tone]')?.getAttribute('data-tone')).toBe('bad');
  });

  it('stays neutral for non-bad tones', () => {
    expect(kindOf('approved', 'good')).toBe('chip-neutral');
  });
});
