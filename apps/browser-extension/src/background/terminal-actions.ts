/**
 * Terminal actions: commands the user configures in the side panel, offered in Slack's message
 * menu, and run in a new terminal window by the desktop's native host
 * (apps/palette-plugin/src/native_host/terminal.rs, installed with `kh native-host install`).
 *
 * Only the commands stored here ever run. A Slack page can pick one by id and describe the message
 * it was picked from, and that description reaches the command as quoted `KH_SLACK_*` variables,
 * never as part of the command itself.
 */
import { NATIVE_HOST } from './repo-sync';

export const TERMINAL_ACTIONS_KEY = 'terminal_actions';
/** Asked for when the first action is saved, so the extension has no standing access to Slack. */
export const SLACK_ORIGIN = 'https://app.slack.com/*';
export const SLACK_SCRIPT_ID = 'kaihuman-slack';

export interface TerminalAction {
  id: string;
  /** The menu entry's text. */
  label: string;
  /** Run by `sh -c` in the new terminal (Terminal.app's own shell on macOS). */
  command: string;
}

/** What the content script can tell about the message whose menu was opened. */
export interface SlackContext {
  team: string;
  channel: string;
  /** The message's own timestamp, its id in Slack's API. */
  ts: string;
  /** The thread's parent, when the message is a reply; else empty. */
  threadTs: string;
  text: string;
  author: string;
  pageUrl: string;
}

const isTerminalAction = (value: unknown): value is TerminalAction => {
  const action = value as Partial<TerminalAction> | null;
  return (
    typeof action?.id === 'string' &&
    typeof action.label === 'string' &&
    typeof action.command === 'string' &&
    action.label.trim() !== '' &&
    action.command.trim() !== ''
  );
};

/** The stored actions, without any entry that is not one. */
export const parseTerminalActions = (value: unknown): TerminalAction[] =>
  Array.isArray(value) ? value.filter(isTerminalAction) : [];

export async function readTerminalActions(): Promise<TerminalAction[]> {
  const data = await chrome.storage.local.get(TERMINAL_ACTIONS_KEY);
  return parseTerminalActions(data[TERMINAL_ACTIONS_KEY]);
}

const text = (value: unknown) => (typeof value === 'string' ? value : '');

/** Slack's client url for the message's thread, which opens it on any workspace. */
export const slackThreadLink = (team: string, channel: string, ts: string) =>
  team && channel && ts
    ? `https://app.slack.com/client/${team}/${channel}/thread/${channel}-${ts}`
    : '';

/** The variables the command sees. Every one is set, empty when unknown, so `$KH_…` is safe. */
export function slackVariables(context: Partial<SlackContext> | undefined): Record<string, string> {
  const team = text(context?.team);
  const channel = text(context?.channel);
  const ts = text(context?.ts);
  const threadTs = text(context?.threadTs);
  return {
    KH_SLACK_TEAM: team,
    KH_SLACK_CHANNEL: channel,
    KH_SLACK_TS: ts,
    KH_SLACK_THREAD_TS: threadTs,
    KH_SLACK_TEXT: text(context?.text),
    KH_SLACK_AUTHOR: text(context?.author),
    KH_SLACK_LINK: slackThreadLink(team, channel, threadTs || ts),
    KH_SLACK_PAGE_URL: text(context?.pageUrl),
  };
}

/** Opens a terminal running the action `id`; answers the terminal's program name. */
export async function runTerminalAction(
  id: string,
  context: Partial<SlackContext> | undefined,
): Promise<{ terminal: string }> {
  const action = (await readTerminalActions()).find((candidate) => candidate.id === id);
  if (!action) throw new Error('That terminal action no longer exists.');
  let answer: { terminal?: unknown; error?: unknown } | undefined;
  try {
    answer = await chrome.runtime.sendNativeMessage(NATIVE_HOST, {
      type: 'RUN_IN_TERMINAL',
      command: action.command,
      context: slackVariables(context),
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Could not reach the kaihuman desktop host (${reason}). Run \`kh native-host install <extension id>\` once.`,
    );
  }
  // An older `kh` answers this message with "Malformed message: unknown variant …".
  if (typeof answer?.error === 'string') throw new Error(answer.error);
  if (typeof answer?.terminal !== 'string') {
    throw new Error('The desktop host did not open a terminal; update `kh`.');
  }
  return { terminal: answer.terminal };
}

/**
 * Registers the Slack script while there is an action to offer and Slack access was granted, and
 * drops it otherwise. Run when actions are saved and on install or update, since an update can
 * move the bundled script.
 */
export async function syncSlackScript(scriptPath: string): Promise<{ registered: boolean }> {
  const existing = await chrome.scripting.getRegisteredContentScripts({ ids: [SLACK_SCRIPT_ID] });
  if (existing.length > 0) {
    await chrome.scripting.unregisterContentScripts({ ids: [SLACK_SCRIPT_ID] });
  }
  const actions = await readTerminalActions();
  const granted = await chrome.permissions.contains({ origins: [SLACK_ORIGIN] });
  if (actions.length === 0 || !granted) return { registered: false };
  await chrome.scripting.registerContentScripts([
    {
      id: SLACK_SCRIPT_ID,
      matches: [SLACK_ORIGIN],
      js: [scriptPath],
      runAt: 'document_idle',
      persistAcrossSessions: true,
    },
  ]);
  return { registered: true };
}

const isSlackPage = (url: string | undefined) => url?.startsWith('https://app.slack.com/') ?? false;

/** The extension's own pages (side panel, popup) are not in a tab, unlike any content script. */
const isExtensionPage = (sender: chrome.runtime.MessageSender) =>
  !sender.tab && sender.id === chrome.runtime.id;

/** The worker's handling of terminal-action messages; undefined for any other message. */
export function handleTerminalMessage(
  message: { type?: string; id?: unknown; context?: unknown },
  sender: chrome.runtime.MessageSender,
  scriptPath: string,
): Promise<object> | undefined {
  if (message.type === 'TERMINAL_ACTION_RUN') {
    // A Slack page, or the side panel's Try; no other site may start a command.
    if (!isSlackPage(sender.url) && !isExtensionPage(sender)) {
      return Promise.reject(new Error('Terminal actions only run from Slack.'));
    }
    return runTerminalAction(
      text(message.id),
      message.context as Partial<SlackContext> | undefined,
    );
  }
  if (message.type === 'TERMINAL_ACTIONS_SYNC') {
    return syncSlackScript(scriptPath);
  }
  return undefined;
}
