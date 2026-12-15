//! `kh doctor`: one row per setup check (kh on PATH, git, gh, a token, the repository, magic for
//! the palette). Only kh and git are required: a failed required check exits 1. No network.

use std::path::Path;
use std::process::{Command, Stdio};

use palette_kaihuman::error::KhError;
use serde_json::{Value, json};

use crate::ctx::Ctx;

#[derive(Debug, clap::Args)]
pub struct Args {}

/// The first line `<bin> --version` prints, if it runs.
fn version_of(bin: &str) -> Option<String> {
    let o = Command::new(bin)
        .arg("--version")
        .stdin(Stdio::null())
        .stderr(Stdio::null())
        .output()
        .ok()
        .filter(|o| o.status.success())?;
    Some(
        String::from_utf8_lossy(&o.stdout)
            .lines()
            .next()?
            .trim()
            .to_string(),
    )
}

pub fn on_path(dir: &Path, path: &str) -> bool {
    std::env::split_paths(path).any(|p| p == dir)
}

fn row(check: &str, ok: bool, required: bool, detail: impl Into<String>) -> Value {
    json!({"check": check, "ok": ok, "required": required, "detail": detail.into()})
}

pub fn run(cx: &Ctx, _a: Args) -> Result<(), KhError> {
    let mut rows = Vec::new();

    let exe = std::env::current_exe().ok();
    let dir = exe.as_deref().and_then(Path::parent);
    let path = cx.var("PATH").unwrap_or_default();
    let listed = dir.is_some_and(|d| on_path(d, &path));
    rows.push(row(
        "kh",
        true,
        true,
        format!(
            "{} at {}{}",
            env!("CARGO_PKG_VERSION"),
            exe.as_deref()
                .map(|p| p.display().to_string())
                .unwrap_or_default(),
            if listed {
                ""
            } else {
                " (its directory is not on PATH)"
            }
        ),
    ));

    let git = version_of("git");
    rows.push(row(
        "git",
        git.is_some(),
        true,
        git.unwrap_or_else(|| "missing: install git (the default store is a clone)".into()),
    ));

    let gh_bin = cx.env.gh_bin.clone().unwrap_or_else(|| "gh".into());
    let gh = version_of(&gh_bin);
    rows.push(row(
        "gh",
        gh.is_some(),
        false,
        gh.unwrap_or_else(|| "missing: install the GitHub CLI for `kh auth login`".into()),
    ));

    let source = super::auth::token_source(cx);
    rows.push(row(
        "token",
        source.is_some(),
        false,
        source.map_or_else(
            || "none: run `kh auth login`".into(),
            |s| format!("from {s}"),
        ),
    ));

    match cx.backend() {
        Ok(b) => rows.push(row("repository", true, false, b.to_json().to_string())),
        Err(e) => rows.push(row("repository", false, false, e.message())),
    }

    let magic = version_of("magic");
    rows.push(row(
        "magic",
        magic.is_some(),
        false,
        magic.unwrap_or_else(|| {
            "missing (only for the palette): curl -fsSL https://magic.boringdevtools.com/install.sh | sh".into()
        }),
    ));

    cx.out.list(&rows, &["check", "ok", "detail"]);
    let failed = rows
        .iter()
        .filter(|r| r["required"] == true && r["ok"] == false)
        .count();
    if failed > 0 {
        return Err(KhError::Other(format!("{failed} required check(s) failed")));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    #[test]
    fn path_lookup() {
        let p = std::env::join_paths(["/a/bin", "/b"]).unwrap();
        let p = p.to_str().unwrap();
        assert!(super::on_path(std::path::Path::new("/a/bin"), p));
        assert!(!super::on_path(std::path::Path::new("/c"), p));
    }
}
