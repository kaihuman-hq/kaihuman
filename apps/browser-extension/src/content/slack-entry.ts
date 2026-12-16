/** The Slack content script: terminal actions in Slack's message menu (see ./slack.ts). */
import { parseTerminalActions, TERMINAL_ACTIONS_KEY } from '../background/terminal-actions';
import { send } from '../palette/port';
import { watchSlackMenus } from './slack';

watchSlackMenus(document, {
  readActions: () =>
    chrome.storage.local
      .get(TERMINAL_ACTIONS_KEY)
      .then((data) => parseTerminalActions(data[TERMINAL_ACTIONS_KEY])),
  onActionsChange: (listener) =>
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[TERMINAL_ACTIONS_KEY]) listener();
    }),
  run: (id, context) => send({ type: 'TERMINAL_ACTION_RUN', id, context }),
});
