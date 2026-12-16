import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TerminalAction } from '../background/terminal-actions';
import {
  INJECTED_ATTR,
  injectInto,
  messageContext,
  parseSlackPath,
  watchSlackMenus,
} from './slack';

const actions: TerminalAction[] = [
  { id: 'a1', label: 'Ask Claude', command: 'claude "$KH_SLACK_TEXT"' },
  { id: 'a2', label: 'Open shell', command: 'bash' },
];

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Slack's message, as far as the script relies on it. */
const message = (ts: string, text: string) => `
  <div class="c-virtual_list__item" data-item-key="${ts}">
    <div data-qa="message_container">
      <span data-qa="message_sender_name">Dana</span>
      <div data-qa="message-text">${text}</div>
      <button data-qa="more_message_actions">⋮</button>
    </div>
  </div>`;

/** Slack's message menu: list items wrapping menu items, with an icon, label and shortcut. */
const menu = () => {
  const root = document.createElement('div');
  root.setAttribute('role', 'menu');
  root.innerHTML = `
    <div class="c-menu_item__li"><div role="menuitem" data-qa="mark_unread"><svg></svg><span class="c-menu_item__label">Mark unread</span></div></div>
    <div class="c-menu_item__li"><div role="menuitem" data-qa="copy_link" id="menu-3"><svg></svg><span class="c-menu_item__label">Copy link</span><span class="c-menu_item__shortcut">L</span></div></div>
    <div class="c-menu_item__li"><div role="menuitem" data-qa="copy_text"><svg></svg><span class="c-menu_item__label">Copy message</span></div></div>`;
  return root;
};

const labels = (root: Element) =>
  [...root.querySelectorAll('[role="menuitem"]')].map((item) =>
    (item.querySelector('[class*="label"]') ?? item).textContent?.trim(),
  );

describe('parseSlackPath', () => {
  it('reads the team, channel and open thread', () => {
    expect(parseSlackPath('/client/T1/C2/thread/C2-1700000000.000100')).toEqual({
      team: 'T1',
      channel: 'C2',
      threadTs: '1700000000.000100',
    });
    expect(parseSlackPath('/client/T1/C2')).toEqual({ team: 'T1', channel: 'C2', threadTs: '' });
    expect(parseSlackPath('/admin')).toEqual({ team: '', channel: '', threadTs: '' });
  });
});

describe('messageContext', () => {
  it('reads the message, its author and timestamp', () => {
    document.body.innerHTML = message('1700000000.000200', ' fix the build ');
    const container = document.querySelector('[data-qa="message_container"]') as Element;
    const context = messageContext(container, {
      pathname: '/client/T1/C2',
      href: 'https://app.slack.com/client/T1/C2',
    } as Location);
    expect(context).toEqual({
      team: 'T1',
      channel: 'C2',
      ts: '1700000000.000200',
      threadTs: '',
      text: 'fix the build',
      author: 'Dana',
      pageUrl: 'https://app.slack.com/client/T1/C2',
    });
  });

  it('takes a reply in the thread pane as part of the open thread', () => {
    document.body.innerHTML = `<div data-qa="threads_flexpane">${message('1700000000.000300', 'reply')}</div>`;
    const container = document.querySelector('[data-qa="message_container"]') as Element;
    const context = messageContext(container, {
      pathname: '/client/T1/C2/thread/C2-1700000000.000100',
      href: '',
    } as Location);
    expect(context.threadTs).toBe('1700000000.000100');
  });

  it('falls back to the permalink for the timestamp', () => {
    document.body.innerHTML = `<div data-qa="message_container"><a href="https://x.slack.com/archives/C2/p1700000000000400">time</a></div>`;
    const container = document.querySelector('[data-qa="message_container"]') as Element;
    expect(messageContext(container, { pathname: '/', href: '' } as Location).ts).toBe(
      '1700000000.000400',
    );
  });
});

describe('injectInto', () => {
  it('adds one entry per action after Copy link, without its shortcut or ids', () => {
    const root = menu();
    expect(injectInto(root, actions, () => {})).toBe(true);
    expect(labels(root)).toEqual([
      'Mark unread',
      'Copy link',
      'Ask Claude',
      'Open shell',
      'Copy message',
    ]);
    const added = root.querySelectorAll(`[${INJECTED_ATTR}]`);
    expect(added).toHaveLength(2);
    expect(added[0].querySelector('[data-qa], [id], [class*="shortcut"]')).toBeNull();
    expect(added[0].className).toBe('c-menu_item__li');
  });

  it('adds nothing twice, and nothing to a menu without Copy link', () => {
    const root = menu();
    injectInto(root, actions, () => {});
    expect(injectInto(root, actions, () => {})).toBe(false);
    expect(root.querySelectorAll(`[${INJECTED_ATTR}]`)).toHaveLength(2);

    const other = document.createElement('div');
    other.innerHTML = '<div role="menuitem">Leave channel</div>';
    expect(injectInto(other, actions, () => {})).toBe(false);
  });

  it('finds Copy link by its text when Slack drops data-qa', () => {
    const root = document.createElement('div');
    root.innerHTML = '<div role="menuitem"><span>Copy link</span></div>';
    injectInto(root, actions.slice(0, 1), () => {});
    expect(labels(root)).toEqual(['Copy link', 'Ask Claude']);
  });

  it('runs the action on click', () => {
    const root = menu();
    const onRun = vi.fn();
    injectInto(root, actions, onRun);
    (root.querySelector(`[${INJECTED_ATTR}="a2"] [role="menuitem"]`) as HTMLElement).click();
    expect(onRun).toHaveBeenCalledWith(actions[1]);
  });
});

describe('watchSlackMenus', () => {
  let stop: () => void;
  let changed: () => void;
  let run: ReturnType<typeof vi.fn>;
  let stored: TerminalAction[];

  beforeEach(async () => {
    document.body.innerHTML = message('1700000000.000200', 'deploy failed');
    window.history.replaceState(null, '', '/client/T1/C2');
    stored = actions;
    run = vi.fn(async () => ({ terminal: 'kitty' }));
    stop = watchSlackMenus(document, {
      readActions: async () => stored,
      onActionsChange: (listener) => {
        changed = listener;
      },
      run,
    });
    await tick();
  });

  afterEach(() => stop());

  const openMenu = async () => {
    document
      .querySelector('[data-qa="more_message_actions"]')
      ?.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    const root = menu();
    document.body.append(root);
    await tick();
    return root;
  };

  it("adds the entries to a message's menu and runs one with the message's context", async () => {
    const root = await openMenu();
    expect(labels(root)).toContain('Ask Claude');
    (root.querySelector(`[${INJECTED_ATTR}="a1"] [role="menuitem"]`) as HTMLElement).click();
    expect(run).toHaveBeenCalledWith(
      'a1',
      expect.objectContaining({
        team: 'T1',
        channel: 'C2',
        ts: '1700000000.000200',
        text: 'deploy failed',
      }),
    );
    await tick();
    expect(document.querySelector('[role="status"]')?.textContent).toBe('Ask Claude: opened kitty');
  });

  it('adds them again when Slack rebuilds the menu', async () => {
    const root = await openMenu();
    root.replaceWith(menu());
    await tick();
    expect(document.querySelectorAll(`[${INJECTED_ATTR}="a1"]`)).toHaveLength(1);
  });

  it('leaves a menu not opened from a message alone', async () => {
    const root = menu();
    document.body.append(root);
    await tick();
    expect(root.querySelector(`[${INJECTED_ATTR}]`)).toBeNull();
  });

  it('follows changes to the actions', async () => {
    stored = [];
    changed();
    await tick();
    const root = await openMenu();
    expect(root.querySelector(`[${INJECTED_ATTR}]`)).toBeNull();
  });

  it('says why a run failed', async () => {
    run.mockRejectedValueOnce(new Error('found no terminal'));
    const root = await openMenu();
    (root.querySelector(`[${INJECTED_ATTR}="a2"] [role="menuitem"]`) as HTMLElement).click();
    await tick();
    expect(document.querySelector('[role="status"]')?.textContent).toBe(
      'Open shell: found no terminal',
    );
  });
});
