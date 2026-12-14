//! Runs the real `kh` binary in a temp home against the fake GitHub through the API store
//! (`Kh::new`, `KH_STORE=api`), a clone of a local bare repository (`Kh::git`, the default
//! store) or a temp local folder (`kh.local()`). Never touches the real keyring (`KH_TEST_SECRETS`) or the real
//! gh (`KH_GH_BIN`, a missing file unless a test sets a fake).

#![allow(dead_code)]

use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

use crate::fake_github::FakeGithub;
use crate::git_fixture::Remote;

pub const REPO: &str = "me/notes";
pub const TOKEN: &str = "tok";

pub struct Kh {
    pub home: tempfile::TempDir,
    pub gh: FakeGithub,
    /// Extra env for every run (`KH_NOW`, `KH_DIR`, …).
    pub env: Vec<(String, String)>,
    pub unset: Vec<String>,
    /// `KAIHUMAN_GITHUB_TOKEN` (None: only the secrets file).
    pub token: Option<String>,
    pub cwd: Option<PathBuf>,
    /// `Kh::git`: the bare remote; runs use the clone store (no `KH_STORE=api`).
    pub remote: Option<Remote>,
}

#[derive(Debug)]
pub struct Run {
    pub code: i32,
    pub stdout: String,
    pub stderr: String,
}

impl Run {
    /// stdout as JSON lines.
    pub fn lines(&self) -> Vec<serde_json::Value> {
        self.stdout
            .lines()
            .map(|l| serde_json::from_str(l).unwrap_or_else(|e| panic!("{e}: {l}")))
            .collect()
    }

    pub fn json(&self) -> serde_json::Value {
        let l = self.lines();
        assert_eq!(l.len(), 1, "one object expected: {self:?}");
        l.into_iter().next().unwrap()
    }

    /// The `{"error":{…}}` object: stderr's last line (warnings may come before it).
    pub fn error(&self) -> serde_json::Value {
        let last = self.stderr.trim().lines().last().unwrap_or_default();
        serde_json::from_str(last).unwrap_or_else(|e| panic!("{e}: {self:?}"))
    }

    pub fn ok(self) -> Self {
        assert_eq!(self.code, 0, "{self:?}");
        self
    }
}

impl Kh {
    /// Fake GitHub with `REPO`/`TOKEN`, palette.json pointing at it.
    pub fn new() -> Self {
        let kh = Kh {
            home: tempfile::tempdir().unwrap(),
            gh: FakeGithub::start(REPO, TOKEN),
            env: vec![],
            unset: vec![],
            token: Some(TOKEN.into()),
            cwd: None,
            remote: None,
        };
        kh.write_settings(&format!(r#"{{"repo":"{REPO}","repos":["{REPO}"]}}"#));
        kh
    }

    /// The git-clone store: `REPO` is a local bare repository seeded with `files`, cloned on
    /// first use into `$XDG_DATA_HOME/kaihuman/repos`; no freshness window, no git config.
    pub fn git(files: &[(&str, &str)]) -> Self {
        let mut kh = Self::new();
        let remote = Remote::new(kh.home.path(), REPO, files);
        kh.set("KH_GIT_BASE", remote.base.to_str().unwrap())
            .set("KH_FRESH_SECS", "0");
        kh.remote = Some(remote);
        kh
    }

    pub fn remote(&self) -> &Remote {
        self.remote.as_ref().expect("Kh::git")
    }

    /// The clone `kh` makes for `REPO`.
    pub fn clone_dir(&self) -> PathBuf {
        self.home.path().join("data/kaihuman/repos").join(REPO)
    }

    /// No palette.json repository.
    pub fn bare() -> Self {
        let kh = Self::new();
        let _ = std::fs::remove_file(kh.settings_file());
        kh
    }

    pub fn settings_file(&self) -> PathBuf {
        self.home.path().join("config/kaihuman/palette.json")
    }

    pub fn write_settings(&self, json: &str) {
        let f = self.settings_file();
        std::fs::create_dir_all(f.parent().unwrap()).unwrap();
        std::fs::write(f, json).unwrap();
    }

    pub fn secrets_file(&self) -> PathBuf {
        self.home.path().join("secrets.json")
    }

    /// A local work tree `<home>/clone` with `.git/` and `.kh/`; returns its path.
    pub fn local(&self) -> PathBuf {
        let d = self.home.path().join("clone");
        std::fs::create_dir_all(d.join(".git")).unwrap();
        std::fs::create_dir_all(d.join(".kh")).unwrap();
        d
    }

    pub fn set(&mut self, k: &str, v: &str) -> &mut Self {
        self.env.push((k.into(), v.into()));
        self
    }

    /// Leaves `k` out of the child's environment (e.g. `KH_TEST_SECRETS`, for the OS keyring).
    pub fn unset(&mut self, k: &str) -> &mut Self {
        self.unset.push(k.into());
        self
    }

    pub fn run(&self, args: &[&str]) -> Run {
        self.run_stdin(args, None)
    }

    /// [`run`](Self::run) with extra env for this run only.
    pub fn run_with(&self, extra: &[(&str, &str)], args: &[&str]) -> Run {
        self.run_in(extra, args, None)
    }

    pub fn run_stdin(&self, args: &[&str], stdin: Option<&str>) -> Run {
        self.run_in(&[], args, stdin)
    }

    fn run_in(&self, extra: &[(&str, &str)], args: &[&str], stdin: Option<&str>) -> Run {
        let h = self.home.path();
        let mut c = Command::new(env!("CARGO_BIN_EXE_kh"));
        c.args(args)
            .env_clear()
            .env("PATH", std::env::var("PATH").unwrap_or_default())
            .env("HOME", h)
            .env("XDG_CONFIG_HOME", h.join("config"))
            .env("XDG_DATA_HOME", h.join("data"))
            .env("XDG_CACHE_HOME", h.join("cache"))
            .env("XDG_STATE_HOME", h.join("state"))
            .env("KAIHUMAN_GITHUB_API", self.gh.api())
            .env("KH_TEST_SECRETS", h.join("secrets.json"))
            // Never the real gh: tests that want one set a fake (`fake_gh::FakeGh`).
            .env("KH_GH_BIN", h.join("no-gh"))
            // the user's git config never leaks in (identity falls back to kh's)
            .env("GIT_CONFIG_GLOBAL", "/dev/null")
            .env("GIT_CONFIG_NOSYSTEM", "1")
            .current_dir(self.cwd.as_deref().unwrap_or(h))
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        if self.remote.is_none() {
            c.env("KH_STORE", "api");
        }
        if let Some(t) = &self.token {
            c.env("KAIHUMAN_GITHUB_TOKEN", t);
        }
        for (k, v) in &self.env {
            c.env(k, v);
        }
        for (k, v) in extra {
            c.env(k, v);
        }
        for k in &self.unset {
            c.env_remove(k);
        }
        let mut child = c.spawn().unwrap();
        {
            let mut i = child.stdin.take().unwrap();
            if let Some(s) = stdin {
                i.write_all(s.as_bytes()).unwrap();
            }
        }
        let o = child.wait_with_output().unwrap();
        Run {
            code: o.status.code().unwrap_or(-1),
            stdout: String::from_utf8_lossy(&o.stdout).into_owned(),
            stderr: String::from_utf8_lossy(&o.stderr).into_owned(),
        }
    }
}

pub fn read(p: &Path) -> String {
    std::fs::read_to_string(p).unwrap()
}
