import { useEffect, useState } from 'preact/hooks';
import {
  readTerminalActions,
  SLACK_ORIGIN,
  TERMINAL_ACTIONS_KEY,
  type TerminalAction,
} from '../background/terminal-actions.js';
import { send } from '../palette/port.js';
import { errorText, field, primary, quiet } from './controls.js';

const newId = () => crypto.randomUUID();

/**
 * Commands offered in Slack's message menu, each opened in a new terminal by the desktop host.
 * Saving asks for access to app.slack.com, which only a click here can do, so nothing is awaited
 * before that request.
 */
export function TerminalActions() {
  // Null until read, so an action added meanwhile is not overwritten by the stored list.
  const [actions, setActions] = useState<TerminalAction[] | null>(null);
  const [status, setStatus] = useState<string>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    let live = true;
    void readTerminalActions().then((stored) => {
      if (live) setActions(stored);
    });
    return () => {
      live = false;
    };
  }, []);

  if (!actions) return null;

  const edit = (id: string, change: Partial<TerminalAction>) =>
    setActions((list) =>
      (list ?? []).map((action) => (action.id === id ? { ...action, ...change } : action)),
    );

  const save = () => {
    setError(undefined);
    setStatus(undefined);
    const kept = actions
      .map((action) => ({ ...action, label: action.label.trim(), command: action.command.trim() }))
      .filter((action) => action.label !== '' && action.command !== '');
    const asked =
      kept.length > 0
        ? chrome.permissions.request({ origins: [SLACK_ORIGIN] })
        : Promise.resolve(true);
    void asked
      .then(async (granted) => {
        await chrome.storage.local.set({ [TERMINAL_ACTIONS_KEY]: kept });
        setActions(kept);
        const { registered } = await send({ type: 'TERMINAL_ACTIONS_SYNC' });
        if (kept.length === 0) setStatus('Saved. Slack shows no terminal actions.');
        else if (!granted || !registered)
          setStatus('Saved, but Slack access was not granted, so the menu shows nothing yet.');
        else setStatus('Saved. Reload Slack to see the entries in its message menu.');
      })
      .catch((failure) => setError(errorText(failure)));
  };

  const tryAction = (action: TerminalAction) => {
    setError(undefined);
    setStatus(undefined);
    void send({ type: 'TERMINAL_ACTION_RUN', id: action.id, context: {} })
      .then((answer) => setStatus(`Opened ${answer.terminal || 'a terminal'}.`))
      .catch((failure) => setError(errorText(failure)));
  };

  return (
    <div class="flex flex-col gap-2">
      <h2 class="text-[12px] font-bold">Slack terminal actions</h2>
      <p class="text-nt-muted">
        Entries for Slack's message menu (app.slack.com), each running a command in a new terminal.
        The message is in <code>$KH_SLACK_TEXT</code>, <code>$KH_SLACK_LINK</code>,{' '}
        <code>$KH_SLACK_AUTHOR</code>, <code>$KH_SLACK_CHANNEL</code> and <code>$KH_SLACK_TS</code>.
        Needs <code>kh native-host install &lt;extension id&gt;</code> once.
      </p>
      {actions.map((action) => (
        <div key={action.id} class="flex flex-col gap-1 border-l-2 border-nt-divider pl-2">
          <input
            class={field}
            aria-label="Menu entry"
            placeholder="Menu entry, e.g. Ask Claude about this"
            value={action.label}
            onInput={(event) => edit(action.id, { label: event.currentTarget.value })}
          />
          <input
            class={`${field} font-mono`}
            aria-label="Command"
            placeholder={'claude "$KH_SLACK_TEXT"'}
            spellcheck={false}
            value={action.command}
            onInput={(event) => edit(action.id, { command: event.currentTarget.value })}
          />
          <div class="flex gap-1.5">
            <button
              type="button"
              class={quiet}
              disabled={action.command.trim() === ''}
              title="Saved actions only"
              onClick={() => tryAction(action)}
            >
              Try
            </button>
            <button
              type="button"
              class={quiet}
              onClick={() =>
                setActions((list) => (list ?? []).filter((other) => other.id !== action.id))
              }
            >
              Remove
            </button>
          </div>
        </div>
      ))}
      <div class="flex gap-1.5">
        <button
          type="button"
          class={quiet}
          onClick={() =>
            setActions((list) => [...(list ?? []), { id: newId(), label: '', command: '' }])
          }
        >
          Add action
        </button>
        <button type="button" class={primary} onClick={save}>
          Save
        </button>
      </div>
      {status && <p class="text-nt-muted">{status}</p>}
      {error && <p class="text-nt-prod [overflow-wrap:anywhere]">{error}</p>}
    </div>
  );
}
