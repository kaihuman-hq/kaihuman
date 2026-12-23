//! `RUN_IN_TERMINAL`: opens a terminal window that runs a command the user configured in the
//! extension (for example from a Slack message's menu).
//!
//! Chrome kills the host and its children once a one-off message is answered, so the terminal is
//! started in a process group of its own and not waited for. The context the extension sends
//! (`KH_*` variables) is written into the script as quoted `export`s rather than passed as the
//! child's environment: terminals such as gnome-terminal and Terminal.app start the shell from a
//! long-running server whose environment is not ours.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

/// Tried in order when `$TERMINAL` is not set or not found. `x-terminal-emulator` first: on
/// Debian and Ubuntu it is the user's own choice.
const LINUX_TERMINALS: [&str; 10] = [
    "x-terminal-emulator",
    "gnome-terminal",
    "konsole",
    "xfce4-terminal",
    "kitty",
    "alacritty",
    "wezterm",
    "ghostty",
    "foot",
    "xterm",
];

/// Why a command was not started.
#[derive(Debug, PartialEq)]
pub enum RunError {
    Invalid(String),
    NoTerminal,
    Spawn(String),
}

impl std::fmt::Display for RunError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            RunError::Invalid(why) => f.write_str(why),
            RunError::NoTerminal => write!(
                f,
                "found no terminal: set $TERMINAL or install one of {}",
                LINUX_TERMINALS.join(", ")
            ),
            RunError::Spawn(why) => write!(f, "could not open the terminal: {why}"),
        }
    }
}

/// `KH_` and capitals, digits or `_`: the extension may describe the context, never set `PATH`,
/// `LD_PRELOAD` or anything else the command depends on.
fn is_context_name(name: &str) -> bool {
    name.len() > 3
        && name.starts_with("KH_")
        && name
            .bytes()
            .all(|byte| byte.is_ascii_uppercase() || byte.is_ascii_digit() || byte == b'_')
}

/// `value` as one POSIX shell word.
fn quote(value: &str) -> String {
    format!("'{}'", value.replace('\'', r"'\''"))
}

/// The shell script the terminal runs: the context as `export`s, then the command. `keep_open`
/// adds an interactive shell afterwards, for terminals that would close when the command ends.
pub fn script(
    command: &str,
    context: &BTreeMap<String, String>,
    keep_open: bool,
) -> Result<String, RunError> {
    if command.trim().is_empty() {
        return Err(RunError::Invalid("the command is empty".into()));
    }
    if command.contains('\0') {
        return Err(RunError::Invalid("the command contains a NUL byte".into()));
    }
    let mut lines = Vec::with_capacity(context.len() + 2);
    for (name, value) in context {
        if !is_context_name(name) {
            return Err(RunError::Invalid(format!(
                "{name} is not a context variable (KH_ and capitals)"
            )));
        }
        if value.contains('\0') {
            return Err(RunError::Invalid(format!("{name} contains a NUL byte")));
        }
        lines.push(format!("export {name}={}", quote(value)));
    }
    lines.push(command.to_string());
    if keep_open {
        lines.push(r#"exec "${SHELL:-/bin/sh}""#.into());
    }
    Ok(lines.join("\n"))
}

/// The argument list that has `terminal` run `script` with `sh`; each terminal spells "run
/// this" differently.
pub fn linux_argv(terminal: &Path, script: &str) -> Vec<String> {
    let name = terminal
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or_default();
    let run = ["sh".to_string(), "-c".into(), script.into()];
    let lead: &[&str] = match name {
        "gnome-terminal" => &["--"],
        "wezterm" => &["start", "--"],
        "kitty" | "foot" => &[],
        "xfce4-terminal" => &["-x"],
        // konsole, alacritty, ghostty, xterm, x-terminal-emulator and most others.
        _ => &["-e"],
    };
    std::iter::once(terminal.display().to_string())
        .chain(lead.iter().map(|arg| arg.to_string()))
        .chain(run)
        .collect()
}

/// `name` itself when it is a path, else the first match on `path` (a `$PATH` value).
fn find(name: &str, path: &str, exists: &dyn Fn(&Path) -> bool) -> Option<PathBuf> {
    if name.contains('/') {
        let candidate = PathBuf::from(name);
        return exists(&candidate).then_some(candidate);
    }
    std::env::split_paths(path)
        .map(|dir| dir.join(name))
        .find(|candidate| exists(candidate))
}

/// `$TERMINAL` when it is there, else the first known terminal on the `PATH`.
pub fn pick_terminal(
    terminal_var: Option<&str>,
    path: &str,
    exists: &dyn Fn(&Path) -> bool,
) -> Option<PathBuf> {
    terminal_var
        .filter(|name| !name.trim().is_empty())
        .and_then(|name| find(name.trim(), path, exists))
        .or_else(|| {
            LINUX_TERMINALS
                .iter()
                .find_map(|name| find(name, path, exists))
        })
}

/// `text` as an AppleScript string literal.
fn applescript_string(text: &str) -> String {
    format!("\"{}\"", text.replace('\\', r"\\").replace('"', "\\\""))
}

/// Terminal.app's `do script` runs in a new window with the user's own shell, which stays open.
pub fn macos_argv(script: &str) -> Vec<String> {
    [
        "osascript",
        "-e",
        "tell application \"Terminal\"",
        "-e",
        "activate",
        "-e",
        &format!("do script {}", applescript_string(script)),
        "-e",
        "end tell",
    ]
    .iter()
    .map(|arg| arg.to_string())
    .collect()
}

fn is_executable(path: &Path) -> bool {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        path.metadata()
            .is_ok_and(|meta| meta.is_file() && meta.permissions().mode() & 0o111 != 0)
    }
    #[cfg(not(unix))]
    {
        path.is_file()
    }
}

/// Opens a terminal running `command` and answers its program's name, without waiting for it.
pub fn run(command: &str, context: &BTreeMap<String, String>) -> Result<String, RunError> {
    let argv = if cfg!(target_os = "macos") {
        macos_argv(&script(command, context, false)?)
    } else {
        let script = script(command, context, true)?;
        let terminal = pick_terminal(
            std::env::var("TERMINAL").ok().as_deref(),
            &std::env::var("PATH").unwrap_or_default(),
            &is_executable,
        )
        .ok_or(RunError::NoTerminal)?;
        linux_argv(&terminal, &script)
    };
    spawn_detached(&argv)?;
    Ok(Path::new(&argv[0])
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or_default()
        .to_string())
}

fn spawn_detached(argv: &[String]) -> Result<(), RunError> {
    use std::process::{Command, Stdio};
    let mut command = Command::new(&argv[0]);
    // Our stdout is Chrome's message pipe: nothing else may write to it.
    command
        .args(&argv[1..])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        // Out of the host's process group, so Chrome closing the host leaves the terminal be.
        command.process_group(0);
    }
    command
        .spawn()
        .map(drop)
        .map_err(|error| RunError::Spawn(format!("{}: {error}", argv[0])))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn context(pairs: &[(&str, &str)]) -> BTreeMap<String, String> {
        pairs
            .iter()
            .map(|(k, v)| (k.to_string(), v.to_string()))
            .collect()
    }

    #[test]
    fn exports_the_context_quoted_before_the_command() {
        let text = script(
            "echo \"$KH_SLACK_TEXT\"",
            &context(&[("KH_SLACK_TEXT", "it's $(rm -rf ~) `x`")]),
            true,
        )
        .unwrap();
        assert_eq!(
            text,
            "export KH_SLACK_TEXT='it'\\''s $(rm -rf ~) `x`'\necho \"$KH_SLACK_TEXT\"\nexec \"${SHELL:-/bin/sh}\""
        );
    }

    #[test]
    fn the_quoted_context_reaches_the_command_unchanged() {
        let value = "it's $(echo no) `echo no` \\ \"q\"\nline";
        let text = script("printf %s \"$KH_X\"", &context(&[("KH_X", value)]), false).unwrap();
        let out = std::process::Command::new("sh")
            .args(["-c", &text])
            .output()
            .unwrap();
        assert_eq!(String::from_utf8(out.stdout).unwrap(), value);
    }

    #[test]
    fn refuses_names_outside_kh_and_empty_commands() {
        for name in ["PATH", "LD_PRELOAD", "KH_", "kh_x", "KH_X;rm"] {
            assert!(matches!(
                script("true", &context(&[(name, "v")]), false),
                Err(RunError::Invalid(_))
            ));
        }
        assert!(matches!(
            script("  ", &BTreeMap::new(), false),
            Err(RunError::Invalid(_))
        ));
    }

    #[test]
    fn spells_run_this_for_each_terminal() {
        let argv = |name: &str| linux_argv(Path::new(&format!("/usr/bin/{name}")), "S");
        assert_eq!(argv("gnome-terminal")[1..], ["--", "sh", "-c", "S"]);
        assert_eq!(argv("wezterm")[1..], ["start", "--", "sh", "-c", "S"]);
        assert_eq!(argv("kitty")[1..], ["sh", "-c", "S"]);
        assert_eq!(argv("xfce4-terminal")[1..], ["-x", "sh", "-c", "S"]);
        assert_eq!(argv("xterm")[1..], ["-e", "sh", "-c", "S"]);
        assert_eq!(argv("konsole")[0], "/usr/bin/konsole");
    }

    #[test]
    fn prefers_terminal_then_the_known_list() {
        let have = |names: &'static [&'static str]| {
            move |path: &Path| names.iter().any(|name| path == Path::new(name))
        };
        let exists = have(&["/bin/kitty", "/usr/bin/xterm", "/opt/my-term"]);
        let path = "/bin:/usr/bin";
        assert_eq!(
            pick_terminal(Some("xterm"), path, &exists),
            Some("/usr/bin/xterm".into())
        );
        assert_eq!(
            pick_terminal(Some("/opt/my-term"), path, &exists),
            Some("/opt/my-term".into())
        );
        // An unknown $TERMINAL falls back to the list, where kitty comes before xterm.
        assert_eq!(
            pick_terminal(Some("nope"), path, &exists),
            Some("/bin/kitty".into())
        );
        assert_eq!(pick_terminal(None, "/sbin", &exists), None);
    }

    #[test]
    fn hands_terminal_app_an_escaped_script() {
        let argv = macos_argv(r#"echo "a\b""#);
        assert_eq!(argv[0], "osascript");
        assert_eq!(argv[6], r#"do script "echo \"a\\b\"""#);
    }
}
