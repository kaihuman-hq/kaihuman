import { render } from 'preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TERMINAL_ACTIONS_KEY } from '../background/terminal-actions';
import { TerminalActions } from './TerminalActions';

let host: HTMLDivElement;
let stored: Record<string, unknown>;
const sent: { type: string }[] = [];
const request = vi.fn(async () => true);

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const waitFor = async (condition: () => boolean) => {
  for (let i = 0; i < 200; i++) {
    if (condition()) return;
    await tick();
  }
  throw new Error(`Timed out; shows: ${host.textContent}`);
};
const button = (text: string) =>
  [...host.querySelectorAll('button')].find((b) => b.textContent === text) as HTMLButtonElement;
const type = (input: HTMLInputElement, value: string) => {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
};

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  stored = {};
  sent.length = 0;
  request.mockClear();
  vi.stubGlobal('chrome', {
    storage: {
      local: {
        get: async () => stored,
        set: async (items: Record<string, unknown>) => Object.assign(stored, items),
      },
    },
    permissions: { request },
    runtime: {
      sendMessage: vi.fn((message: { type: string }, respond?: (r: unknown) => void) => {
        sent.push(message);
        respond?.({ success: true, registered: true, terminal: 'kitty' });
      }),
      lastError: undefined,
    },
  });
});

afterEach(() => {
  render(null, host);
  host.remove();
  vi.unstubAllGlobals();
});

describe('TerminalActions', () => {
  it('saves a new action, asks for Slack access and registers the script', async () => {
    render(<TerminalActions />, host);
    await waitFor(() => Boolean(button('Add action')));
    button('Add action').click();
    await waitFor(() => Boolean(host.querySelector('[aria-label="Command"]')));
    type(host.querySelector('[aria-label="Menu entry"]') as HTMLInputElement, ' Ask Claude ');
    type(host.querySelector('[aria-label="Command"]') as HTMLInputElement, 'claude');
    await tick();
    button('Save').click();
    await waitFor(() => /Reload Slack/.test(host.textContent ?? ''));
    expect(request).toHaveBeenCalledWith({ origins: ['https://app.slack.com/*'] });
    expect(stored[TERMINAL_ACTIONS_KEY]).toEqual([
      expect.objectContaining({ label: 'Ask Claude', command: 'claude' }),
    ]);
    expect(sent.map((message) => message.type)).toContain('TERMINAL_ACTIONS_SYNC');
    expect(host.textContent).toContain('Reload Slack');
  });

  it('tries a saved action through the worker', async () => {
    stored[TERMINAL_ACTIONS_KEY] = [{ id: 'a1', label: 'Shell', command: 'bash' }];
    render(<TerminalActions />, host);
    await tick();
    await waitFor(() => Boolean(button('Try')));
    button('Try').click();
    await waitFor(() => /Opened/.test(host.textContent ?? ''));
    expect(sent).toContainEqual({ type: 'TERMINAL_ACTION_RUN', id: 'a1', context: {} });
    expect(host.textContent).toContain('Opened kitty.');
  });
});
