//! A fake GitHub CLI: a sh script in a temp dir, for `Env::gh_bin` / `KH_GH_BIN`. Never the
//! real gh. `gh auth token` prints `<dir>/token` (exit 1 when it is missing or empty);
//! `gh auth login` copies `<dir>/login-token` there (exit 1 without one). Each call's arguments
//! are appended to `<dir>/calls`.

#![allow(dead_code)]

use std::path::PathBuf;

const SCRIPT: &str = r#"#!/bin/sh
d=$(dirname "$0")
echo "$*" >> "$d/calls"
case "$1 $2" in
  "auth token") [ -s "$d/token" ] || exit 1; cat "$d/token" ;;
  "auth login") [ -s "$d/login-token" ] || exit 1; cp "$d/login-token" "$d/token"; echo "fake gh: logged in" ;;
  *) exit 1 ;;
esac
"#;

pub struct FakeGh {
    pub dir: tempfile::TempDir,
}

impl FakeGh {
    /// `token`: what `gh auth token` prints now (none: exit 1); `login_token`: what a
    /// `gh auth login` logs in with (none: the login fails).
    pub fn new(token: Option<&str>, login_token: Option<&str>) -> Self {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path();
        if let Some(t) = token {
            std::fs::write(p.join("token"), format!("{t}\n")).unwrap();
        }
        if let Some(t) = login_token {
            std::fs::write(p.join("login-token"), format!("{t}\n")).unwrap();
        }
        let bin = p.join("gh");
        std::fs::write(&bin, SCRIPT).unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(&bin, std::fs::Permissions::from_mode(0o755)).unwrap();
        }
        // Another test thread that forks while the script was open for writing keeps it busy
        // (ETXTBSY) until that child execs: wait for it once here, not in the code under test.
        for _ in 0..200 {
            match std::process::Command::new(&bin).arg("--version").output() {
                Err(e) if e.raw_os_error() == Some(26) => {
                    std::thread::sleep(std::time::Duration::from_millis(10))
                }
                _ => break,
            }
        }
        let _ = std::fs::remove_file(p.join("calls"));
        FakeGh { dir }
    }

    pub fn bin(&self) -> PathBuf {
        self.dir.path().join("gh")
    }

    pub fn bin_str(&self) -> String {
        self.bin().display().to_string()
    }

    /// Every call so far, one line of arguments each.
    pub fn calls(&self) -> String {
        std::fs::read_to_string(self.dir.path().join("calls")).unwrap_or_default()
    }
}
