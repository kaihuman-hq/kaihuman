import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as Clipboard from 'expo-clipboard';
import { Share } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Ctx } from './bodies.js';
import { templateUsage } from './template-usage.js';
import { TemplateAddForm, Templates } from './templates-body.js';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
  vi.useRealTimers();
  templateUsage.value = {};
});

const ctx = (content: string, apply: Ctx['apply'] = vi.fn(() => true)): Ctx => ({
  content,
  path: 'Prompts.md',
  now: new Date(2026, 10, 8, 12),
  apply,
  error: null,
});

const PROMPTS = `# Prompts

## Review #work
Review {{file}} for bugs

## Poem #fun
Write a poem
`;

const COMMANDS = `# Commands

## Serve #dev
\`\`\`sh
serve --port {{port}}
\`\`\`
`;

describe('Templates', () => {
  it('filters by search text and by tag chip', () => {
    render(<Templates ctx={ctx(PROMPTS)} kind="prompt" />);
    expect(screen.getByText('Review')).toBeTruthy();
    expect(screen.getByText('Poem')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Search prompts'), { target: { value: 'bugs' } });
    expect(screen.queryByText('Poem')).toBeNull();
    fireEvent.change(screen.getByLabelText('Search prompts'), { target: { value: 'zzz' } });
    expect(screen.getByText('No matching prompts.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Search prompts'), { target: { value: '' } });

    fireEvent.click(screen.getByRole('button', { name: 'Filter by fun' }));
    expect(screen.queryByText('Review')).toBeNull();
    expect(screen.getByText('Poem')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Filter by fun' }));
    expect(screen.getByText('Review')).toBeTruthy();
  });

  it('copies a row without parameters in one tap, without expanding', async () => {
    vi.useFakeTimers();
    render(<Templates ctx={ctx(PROMPTS)} kind="prompt" />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy Poem' }));
    });
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('Write a poem');
    expect(screen.queryByTestId('preview-Poem')).toBeNull();
    expect(screen.getByText('Copied')).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(screen.queryByText('Copied')).toBeNull();
  });

  it('opens a row with missing parameters, then copies once they are filled', async () => {
    render(<Templates ctx={ctx(COMMANDS)} kind="command" />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy Serve' }));
    expect(Clipboard.setStringAsync).not.toHaveBeenCalled();
    const field = screen.getByLabelText('Serve: port');
    expect(document.activeElement).toBe(field);
    fireEvent.change(field, { target: { value: '8080' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy Serve' }));
    });
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('serve --port 8080');
  });

  it('expands and collapses details from the row body', () => {
    render(<Templates ctx={ctx(PROMPTS)} kind="prompt" />);
    fireEvent.click(screen.getByText('Poem'));
    expect(screen.getByTestId('preview-Poem')).toBeTruthy();
    fireEvent.click(screen.getByText('Poem'));
    expect(screen.queryByTestId('preview-Poem')).toBeNull();
  });

  it('shares the interpolated command text and counts it', () => {
    const share = vi
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    render(<Templates ctx={ctx(COMMANDS)} kind="command" />);
    fireEvent.click(screen.getByText('Serve'));
    fireEvent.change(screen.getByLabelText('Serve: port'), { target: { value: '8080' } });
    fireEvent.click(screen.getByRole('button', { name: 'Share Serve' }));
    expect(share).toHaveBeenCalledWith({ message: 'serve --port 8080' });
    expect(templateUsage.value['Prompts.md#Serve']).toBe(1);
  });

  it('lists the most copied entries first from the next open, not under the finger', async () => {
    const { unmount } = render(<Templates ctx={ctx(PROMPTS)} kind="prompt" />);
    const order = () =>
      screen.getAllByRole('button', { name: /^Copy / }).map((b) => b.getAttribute('aria-label'));
    expect(order()).toEqual(['Copy Review', 'Copy Poem']);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy Poem' }));
    });
    expect(templateUsage.value['Prompts.md#Poem']).toBe(1);
    expect(order()).toEqual(['Copy Review', 'Copy Poem']);
    unmount();
    render(<Templates ctx={ctx(PROMPTS)} kind="prompt" />);
    expect(order()).toEqual(['Copy Poem', 'Copy Review']);
  });

  it('saves a new prompt with its tags', () => {
    const apply = vi.fn(() => true);
    const onDone = vi.fn();
    render(<TemplateAddForm ctx={ctx(PROMPTS, apply)} kind="prompt" onDone={onDone} />);
    fireEvent.change(screen.getByLabelText('New prompt title'), { target: { value: 'Haiku' } });
    fireEvent.change(screen.getByLabelText('New prompt text'), { target: { value: 'Write one' } });
    fireEvent.change(screen.getByLabelText('New prompt tags'), { target: { value: '#fun, art' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save prompt' }));
    const result = (apply.mock.calls[0] as unknown as [{ ok: true; content: string }])[0];
    expect(result.content).toContain('## Haiku #fun #art');
    expect(onDone).toHaveBeenCalledOnce();
  });
});
