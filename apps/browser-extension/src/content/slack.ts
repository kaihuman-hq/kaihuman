/**
 * Adds the user's terminal actions to Slack's message menu (the "⋮" or right-click menu, next to
 * "Copy link") on app.slack.com. Registered by the worker only while there are actions to offer
 * (see background/terminal-actions.ts).
 *
 * Slack builds its menus on demand and rebuilds them freely, so a MutationObserver looks for each
 * new menu and adds the entries again whenever they are missing. Slack's class names change with
 * each build; the hooks here are its `data-qa` attributes and ARIA roles, with the visible
 * "Copy link" text as a fallback.
 */
import type { SlackContext, TerminalAction } from '../background/terminal-actions';

export const INJECTED_ATTR = 'data-kh-terminal-action';

/** How long after a click on a message a menu that opens still counts as that message's. */
const MENU_AFTER_POINTER_MS = 5_000;

const MESSAGE_SELECTOR = '[data-qa="message_container"], [data-msg-ts], .c-message_kit__message';
const TS_PATTERN = /^\d+\.\d+$/;

/** The message's timestamp: Slack puts it on the list item, the message or its time link. */
function messageTs(message: Element): string {
  const owner = message.closest('[data-msg-ts]');
  const own = owner?.getAttribute('data-msg-ts');
  if (own && TS_PATTERN.test(own)) return own;
  const item = message.closest('[data-item-key]')?.getAttribute('data-item-key');
  if (item && TS_PATTERN.test(item)) return item;
  const stamp = message.querySelector('[data-ts]')?.getAttribute('data-ts');
  if (stamp && TS_PATTERN.test(stamp)) return stamp;
  // A permalink's `p1700000000123456` is the timestamp without its dot, six digits from the end.
  const href = message.querySelector<HTMLAnchorElement>('a[href*="/p"]')?.getAttribute('href');
  const digits = href?.match(/\/p(\d{7,})(?:[?#]|$)/)?.[1];
  return digits ? `${digits.slice(0, -6)}.${digits.slice(-6)}` : '';
}

/** `/client/<team>/<channel>[/thread/<channel>-<ts>]`, the client's own url. */
export function parseSlackPath(path: string): { team: string; channel: string; threadTs: string } {
  const [, client, team = '', channel = '', ...rest] = path.split('/');
  if (client !== 'client') return { team: '', channel: '', threadTs: '' };
  const thread = rest[0] === 'thread' ? (rest[1] ?? '') : '';
  const threadTs = thread.slice(thread.indexOf('-') + 1);
  return { team, channel, threadTs: TS_PATTERN.test(threadTs) ? threadTs : '' };
}

/** What can be told about `message` from the page; anything not found is empty. */
export function messageContext(message: Element, location: Location): SlackContext {
  const path = parseSlackPath(location.pathname);
  const ts = messageTs(message);
  const inThread = Boolean(
    message.closest('[data-qa="threads_flexpane"], [data-qa="thread_view"], .p-threads_flexpane'),
  );
  const text =
    message.querySelector<HTMLElement>('[data-qa="message-text"], .c-message_kit__blocks')
      ?.innerText ??
    message.querySelector('[data-qa="message-text"], .c-message_kit__blocks')?.textContent ??
    '';
  const author =
    message.querySelector('[data-qa="message_sender_name"], [data-qa="message_sender"]')
      ?.textContent ?? '';
  return {
    team: path.team,
    channel: path.channel,
    ts,
    // A reply's thread is the one open in the side pane; its parent has none of its own.
    threadTs: inThread && path.threadTs !== ts ? path.threadTs : '',
    text: text.trim(),
    author: author.trim(),
    pageUrl: location.href,
  };
}

/** The menu's "Copy link" entry, which marks it as a message's menu and where ours go. */
export function copyLinkItem(menu: Element): HTMLElement | null {
  const byQa = menu.querySelector<HTMLElement>('[data-qa="copy_link"], [data-qa*="copy_link"]');
  if (byQa) return byQa.closest<HTMLElement>('[role="menuitem"]') ?? byQa;
  for (const item of menu.querySelectorAll<HTMLElement>('[role="menuitem"]')) {
    if (item.textContent?.trim().toLowerCase().startsWith('copy link')) return item;
  }
  return null;
}

const TERMINAL_ICON =
  '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="3.5" width="15" height="13" rx="2"/><path d="m6 8 2.5 2L6 12M10.5 12.5H14"/></svg>';

/** Where Slack puts the item's text: its label element, else the first element with text. */
function labelElement(root: Element): Element | null {
  const named = root.querySelector('[class*="label"]');
  if (named) return named;
  for (const element of root.querySelectorAll('*')) {
    if (element.children.length === 0 && element.textContent?.trim()) return element;
  }
  return null;
}

/** Slack wraps each item in a list element of its own; copying that keeps the spacing. */
function itemWrapper(item: HTMLElement, menu: Element): HTMLElement {
  const parent = item.parentElement;
  const own =
    parent &&
    parent !== menu &&
    parent.children.length === 1 &&
    !parent.matches('[role="menu"], [role="group"]');
  return own ? parent : item;
}

/**
 * One entry per action, built from a copy of "Copy link" so it looks like Slack's own. The copy
 * carries none of Slack's event handlers (React finds them through properties a copy lacks), so a
 * click reaches only ours.
 */
function buildEntry(
  wrapper: HTMLElement,
  action: TerminalAction,
  onRun: (action: TerminalAction) => void,
): HTMLElement {
  const entry = wrapper.cloneNode(true) as HTMLElement;
  const item =
    entry.getAttribute('role') === 'menuitem'
      ? entry
      : (entry.querySelector<HTMLElement>('[role="menuitem"]') ?? entry);
  for (const element of [entry, ...entry.querySelectorAll('*')]) {
    element.removeAttribute('id');
    element.removeAttribute('data-qa');
    element.removeAttribute('aria-describedby');
  }
  // The keyboard hint ("L") belongs to Copy link.
  for (const hint of entry.querySelectorAll('[class*="shortcut"], kbd')) hint.remove();
  // After the hint is gone, so it is not taken for the label.
  const label = labelElement(entry);
  if (label) label.textContent = action.label;
  else item.textContent = action.label;
  const icon = entry.querySelector('svg');
  if (icon) icon.outerHTML = TERMINAL_ICON;
  entry.setAttribute(INJECTED_ATTR, action.id);
  item.setAttribute('title', action.command);
  item.tabIndex = -1;
  const run = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
    onRun(action);
  };
  item.addEventListener('click', run);
  item.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') run(event);
  });
  return entry;
}

/** Adds the entries after "Copy link" unless they are there; answers whether it added any. */
export function injectInto(
  menu: Element,
  actions: TerminalAction[],
  onRun: (action: TerminalAction) => void,
): boolean {
  if (actions.length === 0 || menu.querySelector(`[${INJECTED_ATTR}]`)) return false;
  const copyLink = copyLinkItem(menu);
  if (!copyLink) return false;
  const anchor = itemWrapper(copyLink, menu);
  let after: Element = anchor;
  for (const action of actions) {
    const entry = buildEntry(anchor, action, onRun);
    after.after(entry);
    after = entry;
  }
  return true;
}

/** A short note at the bottom of the page, since the menu is gone by the time the answer is in. */
function toast(doc: Document, text: string, failed: boolean) {
  const note = doc.createElement('div');
  note.setAttribute('role', 'status');
  note.textContent = text;
  note.style.cssText = `position:fixed;bottom:24px;left:50%;transform:translateX(-50%);z-index:2147483647;padding:8px 14px;border-radius:6px;font:13px/1.4 system-ui,sans-serif;color:#fff;background:${failed ? '#b3261e' : '#1d1c1d'};box-shadow:0 4px 12px rgba(0,0,0,.3);max-width:80vw`;
  doc.body.append(note);
  setTimeout(() => note.remove(), failed ? 8_000 : 3_000);
}

export interface SlackMenuDeps {
  readActions: () => Promise<TerminalAction[]>;
  onActionsChange: (listener: () => void) => void;
  run: (id: string, context: SlackContext) => Promise<{ terminal?: string }>;
  now?: () => number;
}

/** Watches `doc` for Slack's message menus; answers a function that stops watching. */
export function watchSlackMenus(doc: Document, deps: SlackMenuDeps): () => void {
  const now = deps.now ?? Date.now;
  let actions: TerminalAction[] = [];
  let lastMessage: { element: Element; at: number } | null = null;

  const load = () =>
    deps.readActions().then(
      (loaded) => {
        actions = loaded;
      },
      () => {},
    );
  void load();
  deps.onActionsChange(() => void load());

  // The menu opens from the message's hover toolbar or a right-click on it, both after a pointer
  // event on the message; that is the only way to know which message the menu is for.
  const remember = (event: Event) => {
    const message = (event.target as Element | null)?.closest?.(MESSAGE_SELECTOR);
    if (message) lastMessage = { element: message, at: now() };
  };
  doc.addEventListener('pointerdown', remember, true);
  doc.addEventListener('contextmenu', remember, true);

  const onRun = (action: TerminalAction) => {
    const message = lastMessage?.element;
    // Closes Slack's menu the way a user would.
    doc.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    if (!message) return;
    const context = messageContext(message, doc.location);
    deps.run(action.id, context).then(
      (answer) => toast(doc, `${action.label}: opened ${answer.terminal || 'a terminal'}`, false),
      (error: unknown) =>
        toast(
          doc,
          `${action.label}: ${error instanceof Error ? error.message : String(error)}`,
          true,
        ),
    );
  };

  let scheduled = false;
  const scan = () => {
    scheduled = false;
    if (actions.length === 0) return;
    if (!lastMessage || now() - lastMessage.at > MENU_AFTER_POINTER_MS) return;
    if (!lastMessage.element.isConnected) return;
    for (const menu of doc.querySelectorAll('[role="menu"]')) injectInto(menu, actions, onRun);
  };
  // Slack mutates the page constantly: one scan per batch of changes, and only when nodes were added.
  const observer = new MutationObserver((records) => {
    if (scheduled || !records.some((record) => record.addedNodes.length > 0)) return;
    scheduled = true;
    queueMicrotask(scan);
  });
  observer.observe(doc.body, { childList: true, subtree: true });

  return () => {
    observer.disconnect();
    doc.removeEventListener('pointerdown', remember, true);
    doc.removeEventListener('contextmenu', remember, true);
  };
}
