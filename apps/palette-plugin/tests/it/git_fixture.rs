//! Local bare repositories as the remote of a git-clone store (no network). Shared with
//! `apps/kh` through `#[path]`.

#![allow(dead_code, reason = "each test binary uses a part")]

use std::path::{Path, PathBuf};
use std::process::Command;

/// Runs git in `dir` with a fixed identity and no user/system config; panics on failure.
pub fn git(dir: &Path, args: &[&str]) -> String {
    let o = Command::new("git")
        .arg("-C")
        .arg(dir)
        .args(["-c", "user.name=t", "-c", "user.email=t@example.com"])
        .args([
            "-c",
            "commit.gpgsign=false",
            "-c",
            "init.defaultBranch=main",
        ])
        .args(args)
        .env("GIT_CONFIG_GLOBAL", "/dev/null")
        .env("GIT_CONFIG_NOSYSTEM", "1")
        .output()
        .expect("git runs");
    assert!(
        o.status.success(),
        "git {args:?}: {}",
        String::from_utf8_lossy(&o.stderr)
    );
    String::from_utf8_lossy(&o.stdout).trim().to_string()
}

/// A bare repository `<base>/<owner>/<name>.git` seeded with `files`, plus a work clone
/// (`other`) that plays "someone else" pushing to it.
pub struct Remote {
    pub base: PathBuf,
    pub bare: PathBuf,
    pub other: PathBuf,
}

impl Remote {
    pub fn new(root: &Path, repo: &str, files: &[(&str, &str)]) -> Remote {
        let base = root.join("remotes");
        let bare = base.join(format!("{repo}.git"));
        std::fs::create_dir_all(&bare).unwrap();
        git(&bare, &["init", "-q", "--bare", "-b", "main"]);
        let other = root.join("other");
        git(root, &["clone", "-q", bare.to_str().unwrap(), "other"]);
        git(&other, &["checkout", "-q", "-b", "main"]);
        for (p, c) in files {
            write(&other.join(p), c);
        }
        git(&other, &["add", "-A"]);
        git(&other, &["commit", "-q", "--allow-empty", "-m", "seed"]);
        git(&other, &["push", "-q", "origin", "main"]);
        Remote { base, bare, other }
    }

    /// "Someone else": writes `path` in the other clone, commits and pushes.
    pub fn push_other(&self, path: &str, content: &str, message: &str) {
        git(&self.other, &["pull", "-q", "--rebase", "origin", "main"]);
        write(&self.other.join(path), content);
        git(&self.other, &["add", "-A"]);
        git(&self.other, &["commit", "-q", "-m", message]);
        git(&self.other, &["push", "-q", "origin", "main"]);
    }

    /// A file at the remote's main.
    pub fn show(&self, path: &str) -> Option<String> {
        let o = Command::new("git")
            .arg("-C")
            .arg(&self.bare)
            .args(["show", &format!("main:{path}")])
            .output()
            .unwrap();
        o.status
            .success()
            .then(|| String::from_utf8_lossy(&o.stdout).to_string())
    }

    /// Commit subjects of the remote's main, newest first.
    pub fn log(&self) -> Vec<String> {
        git(&self.bare, &["log", "--format=%s", "main"])
            .lines()
            .map(str::to_string)
            .collect()
    }
}

pub fn write(path: &Path, content: &str) {
    if let Some(d) = path.parent() {
        std::fs::create_dir_all(d).unwrap();
    }
    std::fs::write(path, content).unwrap();
}
