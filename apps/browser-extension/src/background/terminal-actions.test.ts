import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  handleTerminalMessage,
  parseTerminalActions,
  runTerminalAction,
  SLACK_ORIGIN,
  SLACK_SCRIPT_ID,
  slackVariables,
  syncSlackScript,
  TERMINAL_ACTIONS_KEY,
} from './terminal-actions';

let stored: Record<string, unknown>;
let granted: boolean;
let registered: string[];
const sendNativeMessage = vi.fn();
const action = { id: 'a1', label: 'Ask Claude', command: 'claude "$KH_SLACK_TEXT"' };

beforeEach(() => {
  stored = { [TERMINAL_ACTIONS_KEY]: [action] };
  granted = true;
  registered = [];
  sendNativeMessage.mockReset();
  vi.stubGlobal('chrome', {
    storage: { local: { get: async () => stored } },
    runtime: { id: 'ext', sendNativeMessage },
    permissions: { contains: vi.fn(async () => granted) },
    scripting: {
      getRegisteredContentScripts: vi.fn(async ({ ids }: { ids: string[] }) =>
        registered.filter((id) => ids.includes(id)).map((id) => ({ id })),
      ),
      unregisterContentScripts: vi.fn(async ({ ids }: { ids: string[] }) => {
        registered = registered.filter((id) => !ids.includes(id));
      }),
      registerContentScripts: vi.fn(async (scripts: { id: string }[]) => {
        registered.push(...scripts.map((script) => script.id));
      }),
    },
  });
});

describe('parseTerminalActions', () => {
  it('keeps only complete actions', () => {
    expect(
      parseTerminalActions([action, { id: 'x', label: '', command: 'ls' }, null, 'ls']),
    ).toEqual([action]);
    expect(parseTerminalActions(undefined)).toEqual([]);
  });
});

describe('slackVariables', () => {
  it('sets every variable, and links to the thread', () => {
    expect(
      slackVariables({ team: 'T1', channel: 'C2', ts: '1.2', threadTs: '1.1', text: 'hi' }),
    ).toEqual({
      KH_SLACK_TEAM: 'T1',
      KH_SLACK_CHANNEL: 'C2',
      KH_SLACK_TS: '1.2',
      KH_SLACK_THREAD_TS: '1.1',
      KH_SLACK_TEXT: 'hi',
      KH_SLACK_AUTHOR: '',
      KH_SLACK_LINK: 'https://app.slack.com/client/T1/C2/thread/C2-1.1',
      KH_SLACK_PAGE_URL: '',
    });
    expect(slackVariables({ text: 42 as unknown as string }).KH_SLACK_TEXT).toBe('');
  });
});

describe('runTerminalAction', () => {
  it('sends the stored command, never one from the page', async () => {
    sendNativeMessage.mockResolvedValue({ terminal: 'kitty' });
    await expect(runTerminalAction('a1', { text: 'hi', command: 'rm' } as never)).resolves.toEqual({
      terminal: 'kitty',
    });
    expect(sendNativeMessage).toHaveBeenCalledWith('com.kaihuman.palette', {
      type: 'RUN_IN_TERMINAL',
      command: action.command,
      context: expect.objectContaining({ KH_SLACK_TEXT: 'hi' }),
    });
  });

  it('refuses an unknown action without asking the host', async () => {
    await expect(runTerminalAction('gone', {})).rejects.toThrow('no longer exists');
    expect(sendNativeMessage).not.toHaveBeenCalled();
  });

  it("passes on the host's error, and says how to install it when it is missing", async () => {
    sendNativeMessage.mockResolvedValueOnce({ error: 'found no terminal' });
    await expect(runTerminalAction('a1', {})).rejects.toThrow('found no terminal');
    sendNativeMessage.mockRejectedValueOnce(new Error('host not found'));
    await expect(runTerminalAction('a1', {})).rejects.toThrow('kh native-host install');
  });
});

describe('syncSlackScript', () => {
  it('registers the script while there are actions and access', async () => {
    await expect(syncSlackScript('slack.js')).resolves.toEqual({ registered: true });
    expect(chrome.scripting.registerContentScripts).toHaveBeenCalledWith([
      expect.objectContaining({ id: SLACK_SCRIPT_ID, matches: [SLACK_ORIGIN], js: ['slack.js'] }),
    ]);
    // Again, as after an update: replaced, not registered twice.
    await syncSlackScript('slack.js');
    expect(registered).toEqual([SLACK_SCRIPT_ID]);
  });

  it('drops the script without actions or access', async () => {
    registered = [SLACK_SCRIPT_ID];
    granted = false;
    await expect(syncSlackScript('slack.js')).resolves.toEqual({ registered: false });
    expect(registered).toEqual([]);
    granted = true;
    stored = {};
    await expect(syncSlackScript('slack.js')).resolves.toEqual({ registered: false });
  });
});

describe('handleTerminalMessage', () => {
  it('runs actions only for Slack and the extension’s own pages', async () => {
    sendNativeMessage.mockResolvedValue({ terminal: 'kitty' });
    const run = { type: 'TERMINAL_ACTION_RUN', id: 'a1', context: {} };
    await expect(
      handleTerminalMessage(run, { url: 'https://app.slack.com/client/T/C', tab: {} as never }, ''),
    ).resolves.toEqual({ terminal: 'kitty' });
    await expect(handleTerminalMessage(run, { id: 'ext' }, '')).resolves.toEqual({
      terminal: 'kitty',
    });
    await expect(
      handleTerminalMessage(run, { url: 'https://evil.example/', tab: {} as never }, ''),
    ).rejects.toThrow('only run from Slack');
    expect(handleTerminalMessage({ type: 'OTHER' }, {}, '')).toBeUndefined();
  });
});
