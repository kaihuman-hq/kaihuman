# Slack terminal actions

Slack terminal actions put your own commands into Slack's message menu in the browser (app.slack.com). Pick one on a message and a new terminal window opens on your computer and runs the command, with the message's text, link and author in `KH_SLACK_*` environment variables. Use it to hand a Slack message to Claude Code, open a ticket, or start a script about it. The browser extension (`apps/browser-extension`) adds the menu entries, and the `kh` native host (`apps/palette-plugin/src/native_host/terminal.rs`) opens the terminal.

## Setting up Slack terminal actions
<!-- docspack: tags=install,setup,slack,terminal,native host,kh native-host install -->

You need three things: the browser extension, the `kh` binary from 2026-12-16 or later, and its native host installed for the extension.

1. Install `kh` and put it on `PATH` (see the `kh` CLI page). Check that it is recent: an older `kh` answers "Malformed message: unknown variant `RUN_IN_TERMINAL`".
2. Open `chrome://extensions`, find **kaihuman Browser Extension** and copy its id (32 letters).
3. Register `kh` as the extension's native host, once:

   ```sh
   kh native-host install <extension id>
   ```

   This writes `com.kaihuman.palette.json` into the `NativeMessagingHosts` folder of every Chrome, Chromium, Brave, Edge and Vivaldi profile it finds. If you already ran it for the repository sync, run it again only if `kh` moved.
4. Reload the extension in `chrome://extensions`.
5. Open the work side panel (`Alt+Shift+W`, or the popup's **Open work panel**) and click the gear to show the settings.
6. Under **Slack terminal actions**, click **Add action**. Type the text for the menu entry and the command, for example:

   | Menu entry | Command |
   | --- | --- |
   | Ask Claude about this | `claude "Look at this Slack message and suggest a reply: $KH_SLACK_TEXT ($KH_SLACK_LINK)"` |
   | Open a shell | `cd ~/work && bash` |

7. Click **Save**. Chrome asks to let the extension read and change data on `app.slack.com`: allow it. Without that access the entries do not appear.
8. Click **Try** next to an action. A terminal window should open. If it does not, the side panel shows why (see the troubleshooting section).
9. Reload any open Slack tab.

## Running a terminal action from a Slack message
<!-- docspack: tags=usage,slack,message menu,copy link,context menu -->

1. In Slack in the browser, hover a message and click **More actions** (⋮), or right-click the message.
2. Your entries are in the menu right after **Copy link**, with a terminal icon. Click one.
3. A new terminal window opens and runs the command. When the command ends, the window stays open with your shell.
4. A short note at the bottom of the Slack page says which terminal opened, for example "Ask Claude about this: opened kitty", or why nothing did.

Only Slack in the browser is covered. The Slack desktop app is a separate program that extensions cannot reach.

## Variables a Slack terminal action gets
<!-- docspack: tags=env,environment variables,KH_SLACK_TEXT,KH_SLACK_LINK -->

The command runs with these variables set. Each one is empty when Slack's page did not show the value.

| Variable | Value |
| --- | --- |
| `KH_SLACK_TEXT` | The message's text |
| `KH_SLACK_AUTHOR` | The sender's display name |
| `KH_SLACK_LINK` | `https://app.slack.com/client/<team>/<channel>/thread/<channel>-<ts>`, which opens the message's thread |
| `KH_SLACK_TEAM` | The workspace id (`T…`) |
| `KH_SLACK_CHANNEL` | The channel id (`C…`, `D…` or `G…`) |
| `KH_SLACK_TS` | The message's timestamp, its id in Slack's API |
| `KH_SLACK_THREAD_TS` | The thread's timestamp when the message is a reply, else empty |
| `KH_SLACK_PAGE_URL` | The Slack page the action was picked on |

Put the variables in double quotes (`"$KH_SLACK_TEXT"`). They hold whatever someone wrote in Slack, and quotes keep the shell from reading that text as part of your command.

## Which terminal opens and which shell runs the command
<!-- docspack: tags=terminal emulator,TERMINAL,gnome-terminal,kitty,macos,Terminal.app -->

- **Linux:** the terminal in `$TERMINAL`, as Chrome sees it, when set. Otherwise the first of `x-terminal-emulator`, `gnome-terminal`, `konsole`, `xfce4-terminal`, `kitty`, `alacritty`, `wezterm`, `ghostty`, `foot` and `xterm` found on `PATH`. The command runs with `sh -c`, then `exec "$SHELL"` keeps the window open.
- **macOS:** Terminal.app, through `osascript`. The command runs in your login shell.

`sh` does not load your shell's aliases. To use them, wrap the command, for example `zsh -ic 'my-alias "$KH_SLACK_TEXT"'`.

## What a Slack page can and cannot make the computer do
<!-- docspack: tags=security,permissions,native messaging,app.slack.com -->

- Only the commands saved in the side panel run. The script on Slack's page sends the id of the action you clicked and the message's details. It cannot send a command.
- The service worker (`src/background/terminal-actions.ts`) runs an action only for a message from `app.slack.com` or from the extension's own pages (the side panel's **Try**).
- The native host writes the message's details into the script as single-quoted `export` lines and accepts only names that start with `KH_`. A message cannot set `PATH` or other variables, and cannot break out of the quotes.
- The extension has no access to Slack until you save the first action. The Slack script is registered with `chrome.scripting.registerContentScripts` only while actions exist and the access is granted. Removing every action unregisters it.

## When a Slack terminal action does not work
<!-- docspack: tags=troubleshooting,not working,no terminal,host not found -->

| What you see | What to do |
| --- | --- |
| No entries in Slack's menu | Check that an action is saved and that **Save** did not say access was not granted. Reload the Slack tab. Slack can change its page; if the entries stopped appearing after a Slack update, the script needs an update. |
| "Could not reach the kaihuman desktop host (Specified native messaging host not found.)" | Run `kh native-host install <extension id>` with the extension's current id, then reload the extension. |
| "Malformed message: unknown variant `RUN_IN_TERMINAL`" | Your `kh` is older than this feature. Update it, then run `kh native-host install` again if its path changed. |
| "found no terminal" | Install one of the terminals listed above, or set `TERMINAL` in the environment Chrome starts with. |
| "That terminal action no longer exists." | **Try** runs saved actions only: click **Save** first. |
