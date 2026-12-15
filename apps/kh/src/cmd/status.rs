//! `kh status`: the backend and how it was chosen; git: the clone's state (no network); GitHub
//! API: the token source. Owner: T0.

use palette_kaihuman::error::KhError;

use crate::ctx::{Backend, Ctx};

#[derive(Debug, clap::Args)]
pub struct Args {}

pub fn run(cx: &Ctx, _args: Args) -> Result<(), KhError> {
    let backend = cx.backend()?;
    let mut v = backend.to_json();
    match &backend {
        Backend::Local { .. } => {
            v["commit"] = cx.git_commit().into();
        }
        Backend::Git { dir, .. } => {
            // no network: the clone as of its last fetch
            if dir.join(".git").exists() {
                let st = palette_kaihuman::store::git::GitStore::open(
                    dir,
                    palette_kaihuman::store::git::GitOpts::default(),
                )
                .and_then(|g| g.status())?;
                v["clone"] = serde_json::to_value(st).unwrap_or_default();
            } else {
                v["clone"] = serde_json::Value::Null;
            }
        }
        Backend::Github { .. } => {
            v["api"] = cx.env.api.clone().into();
            v["token"] = super::auth::token_source(cx).unwrap_or("none").into();
        }
    }
    v["dry_run"] = cx.g.dry_run.into();
    cx.out.object(&v);
    Ok(())
}
