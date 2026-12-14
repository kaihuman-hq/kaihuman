//! `kh`: agent-first CLI for a kaihuman repository. Logic: `palette_kaihuman::{store,ops}`.
//! Plan: docs/plans/kh-cli-plan.md. Frozen after T0: parse, run, print dry-run changes, map
//! the error to its exit code (0 ok, 1 error, 2 usage, 3 auth, 4 conflict, 5 not found,
//! 6 invalid). Also the palette plugin (`kh palette serve`) and, with argv 1
//! `chrome-extension://…`, the browser extension's native messaging host.

mod cli;
mod cmd;
mod ctx;
mod out;

use clap::Parser;

fn main() {
    // Chrome starts a native messaging host with the extension origin as argv 1 (and on Windows
    // a window handle after it), which no clap noun can take.
    if let Some(origin) = std::env::args().nth(1)
        && origin.starts_with("chrome-extension://")
    {
        std::process::exit(palette_kaihuman::native_host::run(&origin));
    }
    let cli = cli::Cli::parse();
    let cx = ctx::Ctx::from_os(cli.g.clone());
    let result = cli.noun.run(&cx);
    for c in cx.dry_run_changes() {
        let v = serde_json::json!({
            "dry_run": true,
            "path": c.path,
            "op": if c.bytes.is_some() { "put" } else { "delete" },
            "size": c.bytes.as_ref().map(Vec::len),
        });
        cx.out.object(&v);
    }
    if let Err(e) = result {
        cx.out.error(&e);
        std::process::exit(e.exit_code());
    }
}
