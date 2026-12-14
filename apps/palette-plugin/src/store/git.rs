//! Git clone backend (the default): a local clone of the data repository is the cache. Reads come
//! from the work tree after a fetch + fast-forward (at most once per freshness window); every
//! write is one commit with the op's message, pushed at once. A rejected push fetches and
//! rebases; a rebase conflict on this write's own commit drops it (kept under
//! `refs/kh/retried`) and the op is re-applied on the fresh content, like the API backend's
//! retry. A conflict that remains keeps the local commit on the branch and is a `Conflict`
//! (exit 4): nothing is lost, `kh repo sync` retries.
//!
//! One lock file per clone (`<git dir>/kh.lock`) serialises fetch, commit and push between the
//! CLI and the palette. git runs with hooks off, a fixed argv, paths after `--`, no terminal
//! prompts; GitHub auth is `gh auth git-credential` (or `KAIHUMAN_GITHUB_TOKEN`) as an extra
//! credential helper, nothing is stored.

use std::path::{Path, PathBuf};
use std::process::{Command, Output};
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, SystemTime};

use super::local::LocalStore;
use super::{Change, Commit, EditManyFn, Entry, File, Store, edit_many_with};
use crate::error::KhError;

/// Default freshness window: reads within it after a fetch do not fetch again.
pub const DEFAULT_FRESH: Duration = Duration::from_secs(30);
/// Push attempts after a rejection (each one fetches and rebases first).
const PUSH_TRIES: usize = 4;
/// Times an op is applied when its commit cannot be rebased (first try + re-applies).
const APPLY_TRIES: usize = 8;
/// Where a dropped commit stays reachable after a re-apply.
pub const RETRIED_REF: &str = "refs/kh/retried";

/// When the store talks to the remote.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SyncMode {
    /// CLI: reads fetch when stale, writes fetch first and push before returning.
    Inline,
    /// Palette: reads and commits never touch the network; the caller runs [`GitStore::sync`]
    /// off the UI path.
    Background,
}

#[derive(Clone, Debug)]
pub struct GitOpts {
    pub fresh: Duration,
    pub mode: SyncMode,
    /// `gh` for `gh auth git-credential` (none: no gh helper).
    pub gh_bin: Option<String>,
    /// `KAIHUMAN_GITHUB_TOKEN` is set: a helper answers with it (read from git's environment).
    pub env_token: bool,
}

impl Default for GitOpts {
    fn default() -> Self {
        GitOpts {
            fresh: DEFAULT_FRESH,
            mode: SyncMode::Inline,
            gh_bin: None,
            env_token: false,
        }
    }
}

/// `https://github.com/<repo>.git`, or `<base>/<repo>.git` (`KH_GIT_BASE`, tests and mirrors).
pub fn remote_url(base: Option<&str>, repo: &str) -> String {
    let base = base.unwrap_or("https://github.com").trim_end_matches('/');
    format!("{base}/{repo}.git")
}

impl GitOpts {
    /// From the environment and palette.json.
    pub fn from_env(
        env: &crate::config::Env,
        settings: &crate::config::Settings,
        mode: SyncMode,
    ) -> Self {
        GitOpts {
            fresh: settings.fresh(env),
            mode,
            gh_bin: env.gh_bin.clone(),
            env_token: env.token.is_some(),
        }
    }
}

/// `repo`'s clone ([`Settings::clone_dir`](crate::config::Settings::clone_dir)), cloned first
/// when missing.
pub fn for_repo(
    env: &crate::config::Env,
    settings: &crate::config::Settings,
    repo: &str,
    mode: SyncMode,
) -> Result<GitStore, KhError> {
    let dir = settings.clone_dir(env, repo);
    let opts = GitOpts::from_env(env, settings, mode);
    if dir.join(".git").exists() {
        return GitStore::open(&dir, opts);
    }
    GitStore::clone_into(&remote_url(env.git_base.as_deref(), repo), &dir, opts)
}

/// What [`GitStore::sync`] did.
#[derive(Clone, Debug, Default, PartialEq, Eq, serde::Serialize)]
pub struct Synced {
    /// Remote commits taken in.
    pub pulled: usize,
    /// Local commits pushed.
    pub pushed: usize,
    pub head: String,
}

/// [`GitStore::status`]: no network.
#[derive(Clone, Debug, PartialEq, Eq, serde::Serialize)]
pub struct Status {
    pub dir: String,
    pub branch: String,
    pub remote: String,
    pub head: String,
    /// Local commits not on the remote branch (as of the last fetch).
    pub ahead: usize,
    /// Remote commits not taken in yet (as of the last fetch).
    pub behind: usize,
    /// Seconds since the last fetch (none: never).
    pub fetched_secs_ago: Option<u64>,
    /// Changed or untracked files in the work tree.
    pub dirty: usize,
}

pub struct GitStore {
    local: LocalStore,
    root: PathBuf,
    git_dir: PathBuf,
    branch: String,
    opts: GitOpts,
    /// `-c` pairs for every run (fallback identity).
    config: Vec<String>,
    /// A conflict this run left behind (the local commit stays): `edit_many` reports it even
    /// when the re-apply finds nothing left to change.
    stuck: Mutex<Option<String>>,
    /// Set inside `edit_many` while another apply may follow: a commit that cannot be rebased
    /// is then dropped instead of kept.
    may_reapply: AtomicBool,
    /// Test seam: runs before each push (another writer racing in).
    before_push: Mutex<Option<BeforePush>>,
    /// The thread holding the clone lock through this value (the lock is reentrant per
    /// thread: an edit holds it across its reads and its commit).
    owner: Mutex<Option<std::thread::ThreadId>>,
}

/// The clone lock while held; `None` file = taken further up this thread.
struct Held<'a> {
    s: &'a GitStore,
    file: Option<std::fs::File>,
}

impl Drop for Held<'_> {
    fn drop(&mut self) {
        if self.file.take().is_some()
            && let Ok(mut o) = self.s.owner.lock()
        {
            *o = None;
        }
    }
}

type BeforePush = Box<dyn FnMut() + Send>;

fn run(cmd: &mut Command) -> Result<Output, KhError> {
    cmd.output()
        .map_err(|e| KhError::Other(format!("could not run git: {e}")))
}

fn base_cmd(config: &[String]) -> Command {
    let mut c = Command::new("git");
    c.arg("-c")
        .arg("core.hooksPath=/dev/null")
        .args(config.iter().flat_map(|c| ["-c", c.as_str()]))
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("GIT_ASKPASS", "")
        .env("SSH_ASKPASS", "")
        .env_remove("GIT_DIR")
        .env_remove("GIT_WORK_TREE");
    c
}

/// Extra credential helpers (after the user's own) for network commands.
fn auth_config(opts: &GitOpts) -> Vec<String> {
    let mut out = Vec::new();
    if opts.env_token {
        out.push(
            "credential.helper=!f() { test \"$1\" = get && printf 'username=x-access-token\\npassword=%s\\n' \"$KAIHUMAN_GITHUB_TOKEN\"; }; f"
                .into(),
        );
    }
    if let Some(gh) = &opts.gh_bin {
        // the path is quoted for the shell git runs the helper in
        out.push(format!(
            "credential.helper=!'{}' auth git-credential",
            gh.replace('\'', "'\\''")
        ));
    }
    out
}

fn stderr(o: &Output) -> String {
    String::from_utf8_lossy(&o.stderr).trim().to_string()
}

/// A failed network command: auth, unreachable, or something else.
fn net_error(what: &str, o: &Output) -> KhError {
    let e = stderr(o);
    let l = e.to_lowercase();
    let m = format!("git {what} failed: {e}");
    if l.contains("authentication") || l.contains("could not read username") || l.contains("403") {
        KhError::Auth(format!("{m} (log in with `gh auth login`)"))
    } else if l.contains("could not resolve")
        || l.contains("unable to access")
        || l.contains("could not read from remote")
        || l.contains("does not appear to be a git repository")
        || l.contains("connection")
        || l.contains("timed out")
    {
        KhError::Net(m)
    } else {
        KhError::Other(m)
    }
}

/// Fallback author when the user has none configured, so commits never fail on identity.
fn identity(root: &Path) -> Vec<String> {
    let has = |k: &str| {
        base_cmd(&[])
            .arg("-C")
            .arg(root)
            .args(["config", "--get", k])
            .output()
            .is_ok_and(|o| o.status.success() && !o.stdout.trim_ascii().is_empty())
    };
    let mut out = Vec::new();
    if !has("user.name") {
        out.push("user.name=kh".into());
    }
    if !has("user.email") {
        out.push("user.email=kh@users.noreply.github.com".into());
    }
    out
}

impl GitStore {
    /// Clones `url` into `dest` (missing or empty) and opens it. The clone lands in a sibling
    /// temp folder first, so a half clone is never mistaken for one.
    pub fn clone_into(url: &str, dest: &Path, opts: GitOpts) -> Result<Self, KhError> {
        let parent = dest
            .parent()
            .ok_or_else(|| KhError::Usage(format!("{}: no parent folder", dest.display())))?;
        std::fs::create_dir_all(parent)?;
        let name = dest.file_name().and_then(|n| n.to_str()).unwrap_or("clone");
        let lock = lock_file(&parent.join(format!(".{name}.clone.lock")))?;
        if dest.join(".git").exists() {
            drop(lock);
            return Self::open(dest, opts);
        }
        if dest.exists() && std::fs::read_dir(dest)?.next().is_some() {
            return Err(KhError::Usage(format!(
                "{}: exists and is not a git clone",
                dest.display()
            )));
        }
        let tmp = parent.join(format!(".{name}.cloning-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&tmp);
        let o = run(base_cmd(&auth_config(&opts))
            .args(["clone", "-q", "--no-tags", "--"])
            .arg(url)
            .arg(&tmp))?;
        if !o.status.success() {
            let _ = std::fs::remove_dir_all(&tmp);
            return Err(net_error("clone", &o));
        }
        if dest.exists() {
            std::fs::remove_dir(dest)?;
        }
        std::fs::rename(&tmp, dest)?;
        drop(lock);
        let s = Self::open(dest, opts)?;
        s.stamp();
        Ok(s)
    }

    /// An existing clone: the work tree root, on a branch, with an `origin` remote.
    pub fn open(root: &Path, opts: GitOpts) -> Result<Self, KhError> {
        let q = |args: &[&str]| -> Result<String, KhError> {
            let o = run(base_cmd(&[]).arg("-C").arg(root).args(args))?;
            if !o.status.success() {
                return Err(KhError::Usage(format!(
                    "{}: not a usable git clone ({})",
                    root.display(),
                    stderr(&o)
                )));
            }
            Ok(String::from_utf8_lossy(&o.stdout).trim().to_string())
        };
        let top = PathBuf::from(q(&["rev-parse", "--show-toplevel"])?);
        let root = top.canonicalize().unwrap_or(top);
        let git_dir = PathBuf::from(q(&["rev-parse", "--absolute-git-dir"])?);
        let branch = q(&["symbolic-ref", "--short", "-q", "HEAD"])
            .map_err(|_| KhError::Usage(format!("{}: not on a branch", root.display())))?;
        q(&["remote", "get-url", "origin"])?;
        let config = identity(&root);
        Ok(GitStore {
            local: LocalStore::new(&root, false).with_git_config(config.clone()),
            root,
            git_dir,
            branch,
            opts,
            config,
            stuck: Mutex::new(None),
            may_reapply: AtomicBool::new(false),
            before_push: Mutex::new(None),
            owner: Mutex::new(None),
        })
    }

    pub fn root(&self) -> &Path {
        &self.root
    }

    pub fn branch(&self) -> &str {
        &self.branch
    }

    pub fn mode(&self) -> SyncMode {
        self.opts.mode
    }

    fn cmd(&self, net: bool) -> Command {
        let mut cfg = self.config.clone();
        if net {
            cfg.extend(auth_config(&self.opts));
        }
        let mut c = base_cmd(&cfg);
        c.arg("-C").arg(&self.root);
        c
    }

    /// A local git command; failure = `Other` with git's message.
    fn git(&self, args: &[&str]) -> Result<String, KhError> {
        let o = run(self.cmd(false).args(args))?;
        if !o.status.success() {
            return Err(KhError::Other(format!(
                "git {} failed: {}",
                args.first().unwrap_or(&""),
                stderr(&o)
            )));
        }
        Ok(String::from_utf8_lossy(&o.stdout).trim().to_string())
    }

    fn upstream(&self) -> String {
        format!("refs/remotes/origin/{}", self.branch)
    }

    /// Holds the clone's lock until dropped (blocks while another process or thread has it;
    /// free when this thread already holds it).
    fn lock(&self) -> Result<Held<'_>, KhError> {
        let me = std::thread::current().id();
        if self.owner.lock().is_ok_and(|o| *o == Some(me)) {
            return Ok(Held {
                s: self,
                file: None,
            });
        }
        let file = lock_file(&self.git_dir.join("kh.lock"))?;
        if let Ok(mut o) = self.owner.lock() {
            *o = Some(me);
        }
        Ok(Held {
            s: self,
            file: Some(file),
        })
    }

    fn stamp_file(&self) -> PathBuf {
        self.git_dir.join("kh-fetched")
    }

    fn stamp(&self) {
        let _ = std::fs::write(self.stamp_file(), b"");
    }

    fn fetched_ago(&self) -> Option<Duration> {
        let m = std::fs::metadata(self.stamp_file()).ok()?.modified().ok()?;
        Some(SystemTime::now().duration_since(m).unwrap_or_default())
    }

    /// Whether the last fetch is older than the freshness window.
    pub fn is_stale(&self) -> bool {
        self.fetched_ago().is_none_or(|a| a >= self.opts.fresh)
    }

    fn fetch(&self) -> Result<(), KhError> {
        let spec = format!("+refs/heads/{0}:{1}", self.branch, self.upstream());
        let o = run(self
            .cmd(true)
            .args(["fetch", "-q", "--no-tags", "origin", "--"])
            .arg(&spec))?;
        if !o.status.success() {
            return Err(net_error("fetch", &o));
        }
        self.stamp();
        Ok(())
    }

    /// `(ahead, behind)` of HEAD against the fetched remote branch.
    fn counts(&self) -> Result<(usize, usize), KhError> {
        let up = self.upstream();
        if self.git(&["rev-parse", "-q", "--verify", &up]).is_err() {
            // never fetched (an empty remote): everything is ahead
            let n = self
                .git(&["rev-list", "--count", "HEAD"])
                .ok()
                .and_then(|n| n.parse().ok())
                .unwrap_or(0);
            return Ok((n, 0));
        }
        let lr = self.git(&[
            "rev-list",
            "--left-right",
            "--count",
            &format!("HEAD...{up}"),
        ])?;
        let mut it = lr.split_whitespace().map(|n| n.parse().unwrap_or(0));
        Ok((it.next().unwrap_or(0), it.next().unwrap_or(0)))
    }

    fn head(&self) -> String {
        self.git(&["rev-parse", "HEAD"]).unwrap_or_default()
    }

    /// Takes in the fetched remote: fast-forward, or rebase local commits on it. A rebase that
    /// conflicts is aborted (the local commits stay) and returned as `Conflict`.
    fn integrate(&self) -> Result<usize, KhError> {
        let (ahead, behind) = self.counts()?;
        if behind == 0 {
            return Ok(0);
        }
        let up = self.upstream();
        if ahead == 0 {
            self.git(&["merge", "-q", "--ff-only", &up])?;
            return Ok(behind);
        }
        let o = run(self
            .cmd(false)
            .args(["-c", "rebase.autoStash=true", "rebase", "-q", &up]))?;
        if o.status.success() {
            return Ok(behind);
        }
        let _ = self.git(&["rebase", "--abort"]);
        Err(KhError::Conflict(self.conflict_message(ahead)))
    }

    fn conflict_message(&self, ahead: usize) -> String {
        format!(
            "the remote changed the same lines: {ahead} local commit(s) kept in {} (branch {}), not pushed; \
             resolve with `git -C {} pull --rebase` and `git push`, then run `kh repo sync`",
            self.root.display(),
            self.branch,
            self.root.display()
        )
    }

    /// Tests: `f` runs before every push of this store.
    #[doc(hidden)]
    pub fn set_before_push(&self, f: BeforePush) {
        if let Ok(mut b) = self.before_push.lock() {
            *b = Some(f);
        }
    }

    /// `Ok(true)` pushed, `Ok(false)` rejected (the remote moved).
    fn push(&self) -> Result<bool, KhError> {
        if let Some(f) = self
            .before_push
            .lock()
            .ok()
            .as_mut()
            .and_then(|b| b.as_mut())
        {
            f();
        }
        let o = run(self
            .cmd(true)
            .args(["push", "-q", "--porcelain", "origin", "--"])
            .arg(format!("HEAD:refs/heads/{}", self.branch)))?;
        if o.status.success() {
            // the remote branch is now HEAD
            let _ = self.git(&["update-ref", &self.upstream(), "HEAD"]);
            return Ok(true);
        }
        let out = format!("{}{}", String::from_utf8_lossy(&o.stdout), stderr(&o));
        if out.contains("[rejected]")
            || out.contains("non-fast-forward")
            || out.contains("fetch first")
            || out.contains("[remote rejected]") && out.contains("cannot lock ref")
        {
            return Ok(false);
        }
        Err(net_error("push", &o))
    }

    /// Fetch, take in the remote, push local commits; retries a rejected push. Caller holds the
    /// lock.
    fn sync_locked(&self) -> Result<Synced, KhError> {
        let mut done = Synced::default();
        for _ in 0..PUSH_TRIES {
            self.fetch()?;
            done.pulled += self.integrate()?;
            let (ahead, _) = self.counts()?;
            if ahead == 0 || self.push()? {
                done.pushed += ahead;
                done.head = self.head();
                return Ok(done);
            }
        }
        Err(KhError::Conflict(format!(
            "the remote kept moving: local commits kept in {}, run `kh repo sync` again",
            self.root.display()
        )))
    }

    /// `kh repo sync` / the palette's background job: fetch, rebase, push.
    pub fn sync(&self) -> Result<Synced, KhError> {
        let _l = self.lock()?;
        self.sync_locked()
    }

    /// Before a read: sync when stale (inline mode only). A failure is a warning on stderr:
    /// the clone still answers, as of the last fetch.
    fn refresh(&self) {
        if self.opts.mode != SyncMode::Inline || !self.is_stale() {
            return;
        }
        let Ok(_l) = self.lock() else { return };
        if !self.is_stale() && self.opts.fresh > Duration::ZERO {
            return; // another process just did it
        }
        if let Err(e) = self.sync_locked() {
            // stamp anyway: an offline burst should not retry the network on every read
            self.stamp();
            eprintln!("kh: warning: reading the local clone as it is: {e}");
        }
    }

    pub fn status(&self) -> Result<Status, KhError> {
        let (ahead, behind) = self.counts()?;
        let dirty = self
            .git(&["status", "--porcelain", "--untracked-files=all"])?
            .lines()
            .count();
        Ok(Status {
            dir: self.root.display().to_string(),
            branch: self.branch.clone(),
            remote: self.git(&["remote", "get-url", "origin"])?,
            head: self.head(),
            ahead,
            behind,
            fetched_secs_ago: self.fetched_ago().map(|d| d.as_secs()),
            dirty,
        })
    }

    /// After a rebase conflict on this write's own (only) commit: keep it under
    /// [`RETRIED_REF`], drop it from the branch, move to the remote, so the op re-applies.
    fn drop_own_commit(&self) -> Result<(), KhError> {
        self.git(&["update-ref", RETRIED_REF, "HEAD"])?;
        self.git(&["reset", "-q", "--keep", &self.upstream()])?;
        Ok(())
    }

    fn set_stuck(&self, m: &str) {
        if let Ok(mut s) = self.stuck.lock() {
            *s = Some(m.to_string());
        }
    }

    fn commit_inline(&self, changes: &[Change], message: &str) -> Result<Commit, KhError> {
        let _l = self.lock()?;
        let offline = match self.fetch() {
            Ok(()) => {
                if let Err(e) = self.integrate() {
                    self.set_stuck(e.message());
                    return Err(e);
                }
                None
            }
            Err(KhError::Net(m)) => Some(m),
            Err(e) => return Err(e),
        };
        let written = self.local.commit(changes, message)?;
        let Some(sha) = self.local.git_commit_paths(&written.paths, message)? else {
            return Ok(Commit {
                sha: None,
                paths: Vec::new(),
            });
        };
        if let Some(m) = offline {
            return Err(KhError::Net(format!(
                "saved as local commit {sha} in {}, not pushed ({m}); `kh repo sync` pushes it",
                self.root.display()
            )));
        }
        for _ in 0..PUSH_TRIES {
            match self.push() {
                Ok(true) => {
                    return Ok(Commit {
                        sha: Some(self.head()),
                        paths: written.paths,
                    });
                }
                Ok(false) => {}
                Err(KhError::Net(m)) => {
                    return Err(KhError::Net(format!(
                        "saved as local commit {sha} in {}, not pushed ({m}); `kh repo sync` pushes it",
                        self.root.display()
                    )));
                }
                Err(e) => return Err(e),
            }
            self.fetch()?;
            match self.integrate() {
                Ok(_) => continue,
                Err(KhError::Conflict(m)) => {
                    let (ahead, _) = self.counts()?;
                    if ahead == 1 && self.may_reapply.load(Ordering::SeqCst) {
                        self.drop_own_commit()?;
                        return Err(KhError::Conflict(format!(
                            "{} changed on the remote meanwhile",
                            written.paths.join(", ")
                        )));
                    }
                    self.set_stuck(&m);
                    return Err(KhError::Conflict(m));
                }
                Err(e) => return Err(e),
            }
        }
        Err(KhError::Conflict(format!(
            "the remote kept moving: commit {sha} kept in {}, run `kh repo sync`",
            self.root.display()
        )))
    }

    fn commit_background(&self, changes: &[Change], message: &str) -> Result<Commit, KhError> {
        let _l = self.lock()?;
        let written = self.local.commit(changes, message)?;
        let sha = self.local.git_commit_paths(&written.paths, message)?;
        Ok(Commit {
            paths: if sha.is_some() {
                written.paths
            } else {
                Vec::new()
            },
            sha,
        })
    }
}

/// 20-80 ms times the attempt, jittered so racing writers spread out.
fn backoff(attempt: usize) -> Duration {
    let mut b = [0u8; 1];
    let _ = getrandom::fill(&mut b);
    Duration::from_millis((20 + u64::from(b[0]) * 60 / 255) * attempt as u64)
}

/// Opens (creating) `path` and takes its exclusive lock; released when the file is dropped.
fn lock_file(path: &Path) -> Result<std::fs::File, KhError> {
    let f = std::fs::OpenOptions::new()
        .create(true)
        .truncate(false)
        .write(true)
        .open(path)?;
    f.lock()
        .map_err(|e| KhError::Other(format!("{}: could not lock: {e}", path.display())))?;
    Ok(f)
}

impl Store for GitStore {
    fn kind(&self) -> &'static str {
        "git"
    }

    fn name(&self) -> String {
        self.root.display().to_string()
    }

    fn tree(&self) -> Result<Vec<Entry>, KhError> {
        self.refresh();
        self.local.tree()
    }

    fn read(&self, path: &str) -> Result<Option<File>, KhError> {
        self.refresh();
        self.local.read(path)
    }

    fn commit(&self, changes: &[Change], message: &str) -> Result<Commit, KhError> {
        super::check_changes(changes)?;
        match self.opts.mode {
            SyncMode::Inline => self.commit_inline(changes, message),
            SyncMode::Background => self.commit_background(changes, message),
        }
    }

    fn edit_many(
        &self,
        paths: &[&str],
        message: &str,
        f: EditManyFn<'_>,
    ) -> Result<Commit, KhError> {
        // reads and commit under one lock: no other local writer slips in between
        let _l = self.lock()?;
        if let Ok(mut s) = self.stuck.lock() {
            *s = None;
        }
        // Each apply but the last may drop its own commit and retry on fresh content.
        struct Tries<'a> {
            s: &'a GitStore,
            left: std::sync::atomic::AtomicUsize,
        }
        impl Store for Tries<'_> {
            fn kind(&self) -> &'static str {
                self.s.kind()
            }
            fn name(&self) -> String {
                self.s.name()
            }
            fn tree(&self) -> Result<Vec<Entry>, KhError> {
                self.s.tree()
            }
            fn read(&self, path: &str) -> Result<Option<File>, KhError> {
                self.s.read(path)
            }
            fn commit(&self, changes: &[Change], message: &str) -> Result<Commit, KhError> {
                let before = self.left.load(Ordering::SeqCst);
                if before < APPLY_TRIES {
                    // another writer won the race: let it finish before reading again
                    std::thread::sleep(backoff(APPLY_TRIES - before));
                }
                let left = before.saturating_sub(1);
                self.left.store(left, Ordering::SeqCst);
                self.s.may_reapply.store(left > 0, Ordering::SeqCst);
                self.s.commit(changes, message)
            }
        }
        let tries = Tries {
            s: self,
            left: std::sync::atomic::AtomicUsize::new(APPLY_TRIES),
        };
        let r = edit_many_with(&tries, paths, message, f, APPLY_TRIES);
        self.may_reapply.store(false, Ordering::SeqCst);
        match self.stuck.lock().ok().and_then(|mut s| s.take()) {
            Some(m) => Err(KhError::Conflict(m)),
            None => r,
        }
    }
}
