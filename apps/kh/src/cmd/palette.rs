//! `kh palette serve`: the magic-palette plugin process (protocol v1 on stdin/stdout), what
//! `magic-palette --plugin kaihuman` runs. Logic: `palette_kaihuman::plugin`.

use std::io::{BufRead, Cursor, Read, Write};
use std::sync::Arc;

use palette_kaihuman::error::KhError;
use palette_kaihuman::plugin::{self, Setup};

use crate::ctx::Ctx;

/// The protocol version this plugin speaks (`hello.v`, `ready.v`).
const PROTOCOL: u64 = 1;

#[derive(Debug, clap::Args)]
pub struct Args {
    #[command(subcommand)]
    cmd: Verb,
}

#[derive(Debug, clap::Subcommand)]
enum Verb {
    /// Run the palette plugin on stdin/stdout until `shutdown` or EOF (started by magic-palette)
    Serve,
}

/// `Some(v)` when `line` is a `hello` whose `v` is not [`PROTOCOL`] (a missing `v` reads as 0).
fn foreign_hello(line: &str) -> Option<u64> {
    let msg: serde_json::Value = serde_json::from_str(line).ok()?;
    if msg.get("type")?.as_str()? != "hello" {
        return None;
    }
    let v = msg
        .get("v")
        .and_then(serde_json::Value::as_u64)
        .unwrap_or(0);
    (v != PROTOCOL).then_some(v)
}

pub fn run(cx: &Ctx, args: Args) -> Result<(), KhError> {
    let Verb::Serve = args.cmd;
    let mut setup = Setup::from_os();
    if cx.var("KH_TEST_SECRETS").is_some() {
        setup.secrets = Arc::from(cx.secrets());
    }
    // The plugin loop answers any `hello` with `ready` v1; a host speaking another version must
    // hear no instead, before anything else happens.
    let mut stdin = std::io::stdin().lock();
    let mut first = String::new();
    while first.trim().is_empty() {
        first.clear();
        if stdin.read_line(&mut first)? == 0 {
            return Ok(());
        }
    }
    if let Some(v) = foreign_hello(&first) {
        let msg = serde_json::json!({
            "type": "error",
            "message": format!("kaihuman speaks protocol {PROTOCOL}, the host sent hello v {v}"),
        });
        let mut out = std::io::stdout().lock();
        let _ = writeln!(out, "{msg}");
        let _ = out.flush();
        std::process::exit(2);
    }
    let code = plugin::serve(Cursor::new(first).chain(stdin), std::io::stdout(), setup);
    if code != 0 {
        std::process::exit(code);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::foreign_hello;

    #[test]
    fn only_a_hello_with_another_version_is_foreign() {
        assert_eq!(foreign_hello(r#"{"type":"hello","v":1}"#), None);
        assert_eq!(foreign_hello(r#"{"type":"hello","v":2}"#), Some(2));
        assert_eq!(foreign_hello(r#"{"type":"hello"}"#), Some(0));
        assert_eq!(foreign_hello(r#"{"type":"query","v":9}"#), None);
        assert_eq!(foreign_hello("not json"), None);
    }
}
