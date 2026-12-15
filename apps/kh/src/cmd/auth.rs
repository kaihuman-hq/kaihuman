//! `kh auth login|logout|status`. Owner: T0. Same token as the palette: `KAIHUMAN_GITHUB_TOKEN`,
//! else `gh auth token` (the GitHub CLI is a prerequisite), else the legacy keyring entry
//! `kaihuman-palette/github-token`. kh stores no token itself.

use std::process::Stdio;
use std::sync::Arc;

use palette_kaihuman::auth::login::use_repo;
use palette_kaihuman::auth::token::{self, GhToken};
use palette_kaihuman::cli::LOGGED_OUT;
use palette_kaihuman::config::{Settings, is_repo_name};
use palette_kaihuman::error::KhError;
use palette_kaihuman::ops::Outcome;
use palette_kaihuman::plugin::{self, Cx, Out};

use crate::ctx::{Backend, Ctx};

#[derive(Debug, clap::Args)]
pub struct Args {
    #[command(subcommand)]
    cmd: Verb,
}

#[derive(Debug, clap::Subcommand)]
enum Verb {
    /// Log in with the GitHub CLI (`gh auth login`) and choose the repository (--repo)
    Login,
    /// Remove the legacy keyring token (`gh auth logout` logs gh out)
    Logout,
    /// Token source (env, gh, keyring) and whether it can read the repository (exit 3 if not)
    Status,
}

/// `env`, `gh`, `keyring` or none.
pub fn token_source(cx: &Ctx) -> Option<&'static str> {
    cx.token_and_source().ok().map(|(_, s)| s.as_str())
}

fn plugin_cx(cx: &Ctx) -> Cx {
    Cx::new(
        cx.env.clone(),
        Arc::from(cx.secrets()),
        Arc::new(plugin::now_ms),
        Out::new(std::io::sink()),
    )
}

/// Makes sure gh has a token: runs `gh auth login` (interactive, on this terminal) unless
/// `gh auth token` already answers.
fn gh_login(cx: &Ctx) -> Result<(), KhError> {
    let bin = cx.env.gh_bin.as_deref().unwrap_or("gh");
    match token::gh_token(&cx.env) {
        GhToken::Token(_) => return Ok(()),
        GhToken::Missing => return Err(KhError::Auth(token::GH_MISSING.into())),
        GhToken::None => {}
    }
    let status = token::gh_command(&cx.env, bin, &["auth", "login"])
        .stdin(Stdio::inherit())
        // stdout is kh's (JSON) output: gh talks on stderr.
        .stdout(Stdio::from(std::io::stderr()))
        .stderr(Stdio::inherit())
        .status()
        .map_err(|_| KhError::Auth(token::GH_MISSING.into()))?;
    if !status.success() || token::gh_token(&cx.env).token().is_none() {
        return Err(KhError::Auth(
            "`gh auth login` did not log in; run it yourself, then `kh auth login` again".into(),
        ));
    }
    Ok(())
}

/// `--repo` / `KH_REPO` if given (validated), else none (login keeps the one in use).
fn requested_repo(cx: &Ctx) -> Result<Option<String>, KhError> {
    match cx.g.repo.clone().or_else(|| cx.var("KH_REPO")) {
        Some(r) if !is_repo_name(&r) => {
            Err(KhError::Usage(format!("{r}: not an owner/name repository")))
        }
        other => Ok(other),
    }
}

/// Maps the String errors of `auth::login` / `Client::can_read_repo` to exit codes.
pub fn login_error(e: String) -> KhError {
    if e.contains("rejected the token")
        || e.contains("cannot see it")
        || e.contains("answered 401")
        || e.contains("answered 403")
    {
        KhError::Auth(e)
    } else if e.starts_with("Could not reach GitHub") {
        KhError::Net(e)
    } else if e.starts_with("No repository") {
        KhError::Usage(e)
    } else {
        KhError::Other(e)
    }
}

pub fn run(cx: &Ctx, args: Args) -> Result<(), KhError> {
    if cx.g.dry_run && !matches!(args.cmd, Verb::Status) {
        return Err(KhError::Usage("auth login/logout have no --dry-run".into()));
    }
    match args.cmd {
        Verb::Login => {
            let repo = requested_repo(cx)?;
            gh_login(cx)?;
            let message = use_repo(&plugin_cx(cx), repo).map_err(login_error)?;
            let current = Settings::load(&cx.env).repo();
            let mut o = Outcome::new("auth.login").with("message", message);
            if let Some(r) = current {
                o = o.with("repo", r);
            }
            cx.out.outcome(&o);
            Ok(())
        }
        Verb::Logout => {
            token::forget_token(cx.secrets().as_ref()).map_err(KhError::Other)?;
            let mut note = LOGGED_OUT.to_string();
            if cx.env.token.is_some() {
                note.push_str(" KAIHUMAN_GITHUB_TOKEN is still set.");
            }
            cx.out
                .outcome(&Outcome::new("auth.logout").with("note", note));
            Ok(())
        }
        Verb::Status => {
            let source = token_source(cx);
            let repo = match cx.backend() {
                Ok(Backend::Github { repo, .. } | Backend::Git { repo, .. }) => Some(repo),
                _ => Settings::load(&cx.env).repo(),
            };
            let mut v = serde_json::json!({
                "logged_in": source.is_some(), "source": source.unwrap_or("none"), "repo": repo,
                "api": cx.env.api,
            });
            let check = match (&repo, source) {
                (Some(r), Some(_)) => Some(cx.client(r)?.can_read_repo()),
                _ => None,
            };
            if let Some(c) = &check {
                v["repo_access"] = c.is_ok().into();
            }
            cx.out.object(&v);
            match (source, check) {
                (None, _) => Err(KhError::Auth(token::NOT_LOGGED_IN.into())),
                (_, Some(Err(e))) => Err(login_error(e)),
                _ => Ok(()),
            }
        }
    }
}
