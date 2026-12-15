//! `kh repo list|use|current`: palette.json's repository, shared with the palette. `kh repo
//! clone|status|sync`: the repository's local clone (the default store).

use palette_kaihuman::config::{Settings, is_repo_name};
use palette_kaihuman::error::KhError;
use palette_kaihuman::ops::Outcome;
use palette_kaihuman::plugin::now_ms;

use crate::ctx::{Backend, Ctx};
use palette_kaihuman::store::git::{GitOpts, GitStore, SyncMode, remote_url};

/// `--repo` / `KH_REPO` / palette.json's repository.
fn current_repo(cx: &Ctx) -> Option<String> {
    cx.g.repo
        .clone()
        .or_else(|| cx.var("KH_REPO"))
        .or_else(|| Settings::load(&cx.env).repo())
}

fn absolute(cx: &Ctx, p: &std::path::Path) -> std::path::PathBuf {
    let p = cx.cwd.join(p);
    p.canonicalize().unwrap_or(p)
}

/// The current repository's existing clone (exit 5 when not cloned yet).
fn open_clone(cx: &Ctx) -> Result<(String, GitStore), KhError> {
    let repo = match cx.backend() {
        Ok(Backend::Git { repo, .. } | Backend::Github { repo, .. }) => repo,
        _ => current_repo(cx)
            .ok_or_else(|| KhError::Usage("no repository: kh repo use owner/name".into()))?,
    };
    let settings = Settings::load(&cx.env);
    let dir = settings.clone_dir(&cx.env, &repo);
    if !dir.join(".git").exists() {
        return Err(KhError::NotFound(format!(
            "{repo} has no clone at {}: kh repo clone",
            dir.display()
        )));
    }
    let opts = GitOpts::from_env(&cx.env, &settings, SyncMode::Inline);
    Ok((repo, GitStore::open(&dir, opts)?))
}

#[derive(Debug, clap::Args)]
pub struct Args {
    #[command(subcommand)]
    cmd: Verb,
}

#[derive(Debug, clap::Subcommand)]
enum Verb {
    /// Known repositories (palette.json), plus the token's with --remote
    List {
        /// Also ask GitHub for the repositories the token can see
        #[arg(long)]
        remote: bool,
    },
    /// Make owner/name the current repository (checked against GitHub when logged in)
    Use { repo: String },
    /// The current repository (exit 5 when none)
    Current,
    /// Clone the repository (default: the current one), or adopt an existing clone with --path
    Clone {
        /// owner/name (default: the current repository)
        repo: Option<String>,
        /// Where the clone is or goes (default $XDG_DATA_HOME/kaihuman/repos/<owner>/<name>)
        #[arg(long)]
        path: Option<String>,
    },
    /// The clone's state without network: branch, ahead/behind, last fetch, changed files
    Status,
    /// Fetch, take in remote commits, push local ones (resolves nothing by force)
    Sync,
}

pub fn run(cx: &Ctx, args: Args) -> Result<(), KhError> {
    let mut settings = Settings::load(&cx.env);
    match args.cmd {
        Verb::List { remote } => {
            let current = settings.repo();
            let mut names = settings.known_repos();
            if remote {
                let any = names.first().cloned().unwrap_or_else(|| "x/x".into());
                for r in cx.client(&any)?.user_repos().map_err(KhError::Other)? {
                    if !names.contains(&r.full_name) {
                        names.push(r.full_name);
                    }
                }
            }
            let items: Vec<_> = names
                .into_iter()
                .map(|r| {
                    serde_json::json!({
                        "kind": "repo", "repo": r, "current": current.as_deref() == Some(&r),
                    })
                })
                .collect();
            cx.out.list(&items, &["repo", "current"]);
            Ok(())
        }
        Verb::Use { repo } => {
            if !is_repo_name(&repo) {
                return Err(KhError::Usage(format!(
                    "{repo}: not an owner/name repository"
                )));
            }
            if let Ok(client) = cx.client(&repo) {
                client
                    .can_read_repo()
                    .map_err(|e| match super::auth::login_error(e) {
                        // the token works but cannot see this repository
                        KhError::Auth(m) if m.contains("cannot see it") => KhError::NotFound(m),
                        other => other,
                    })?;
            }
            settings.use_repo(&repo, now_ms());
            if !cx.g.dry_run {
                settings.save(&cx.env).map_err(KhError::Other)?;
            }
            cx.out.outcome(&Outcome::new("repo.use").with("repo", repo));
            Ok(())
        }
        Verb::Clone { repo, path } => {
            let repo = match repo.or_else(|| current_repo(cx)) {
                Some(r) if is_repo_name(&r) => r,
                Some(r) => {
                    return Err(KhError::Usage(format!("{r}: not an owner/name repository")));
                }
                None => {
                    return Err(KhError::Usage(
                        "which repository? kh repo clone owner/name".into(),
                    ));
                }
            };
            if let Some(p) = &path {
                settings
                    .clones
                    .insert(repo.clone(), absolute(cx, std::path::Path::new(p)));
            }
            let dir = settings.clone_dir(&cx.env, &repo);
            let existed = dir.join(".git").exists();
            if cx.g.dry_run {
                cx.out.outcome(
                    &Outcome::new("repo.clone")
                        .with("repo", repo)
                        .with("dir", dir.display().to_string())
                        .with("cloned", false),
                );
                return Ok(());
            }
            let opts = GitOpts::from_env(&cx.env, &settings, SyncMode::Inline);
            let store = if existed {
                GitStore::open(&dir, opts)?
            } else {
                GitStore::clone_into(&remote_url(cx.env.git_base.as_deref(), &repo), &dir, opts)?
            };
            if path.is_some() {
                settings.save(&cx.env).map_err(KhError::Other)?;
            }
            cx.out.outcome(
                &Outcome::new("repo.clone")
                    .with("repo", repo)
                    .with("dir", store.root().display().to_string())
                    .with("branch", store.branch())
                    .with("cloned", !existed),
            );
            Ok(())
        }
        Verb::Status => {
            let (repo, store) = open_clone(cx)?;
            let mut v = serde_json::to_value(store.status()?).unwrap_or_default();
            v["repo"] = repo.into();
            cx.out.object(&v);
            Ok(())
        }
        Verb::Sync => {
            let (repo, store) = open_clone(cx)?;
            if cx.g.dry_run {
                return Err(KhError::Usage(
                    "repo sync has no dry run: see kh repo status".into(),
                ));
            }
            let done = store.sync()?;
            cx.out.outcome(
                &Outcome::new("repo.sync")
                    .with("repo", repo)
                    .with("pulled", done.pulled)
                    .with("pushed", done.pushed)
                    .with("head", done.head),
            );
            Ok(())
        }
        Verb::Current => match settings.repo() {
            Some(r) => {
                cx.out.object(&serde_json::json!({"repo": r}));
                Ok(())
            }
            None => Err(KhError::NotFound(
                "no current repository: kh repo use owner/name".into(),
            )),
        },
    }
}
