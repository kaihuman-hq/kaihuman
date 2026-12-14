//! `kh native-host install <extension id>`: registers `kh` as the browser extension's native
//! messaging host, the same code as the plugin's `[cli]` `native-host install`. Chrome then
//! starts `kh chrome-extension://<id>/` (dispatched in `main.rs`).

use palette_kaihuman::error::KhError;
use palette_kaihuman::native_host;
use palette_kaihuman::ops::Outcome;

use crate::ctx::Ctx;

#[derive(Debug, clap::Args)]
pub struct Args {
    #[command(subcommand)]
    cmd: Verb,
}

#[derive(Debug, clap::Subcommand)]
enum Verb {
    /// Write the host manifest for every Chromium-family browser profile found
    Install {
        /// The extension id from chrome://extensions
        extension_id: String,
    },
}

pub fn run(cx: &Ctx, args: Args) -> Result<(), KhError> {
    if cx.g.dry_run {
        return Err(KhError::Usage(
            "native-host install has no --dry-run".into(),
        ));
    }
    let Verb::Install { extension_id } = args.cmd;
    let bin = std::env::current_exe()
        .map_err(|e| KhError::Other(format!("could not tell where this binary is: {e}")))?;
    // Like the plugin's `[cli]`: hosts still under the old name move to this binary first.
    let moved = native_host::migrate(&cx.env.config_home, &bin).map_err(KhError::Other)?;
    let files = native_host::install(&cx.env.config_home, &bin, &extension_id).map_err(|e| {
        if e.contains("not an extension id") {
            KhError::Invalid(e)
        } else {
            KhError::NotFound(e)
        }
    })?;
    let paths = |v: Vec<std::path::PathBuf>| -> Vec<String> {
        v.iter().map(|p| p.display().to_string()).collect()
    };
    let mut o = Outcome::new("native_host.install")
        .with("binary", bin.display().to_string())
        .with("files", paths(files))
        .with("message", "Reload the extension to connect it.");
    if !moved.is_empty() {
        o = o.with("moved", paths(moved));
    }
    cx.out.outcome(&o);
    Ok(())
}
