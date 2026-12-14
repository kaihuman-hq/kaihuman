//! `plugin run kaihuman -- ...` commands: `login [--repo o/n]`, `logout`,
//! `native-host install <extension id>`; `kh auth login|logout` and `kh native-host install` run
//! the same code. Port of the CLI parts of REF `main.rs`.

use palette_core::proto::Stream;

use crate::auth::{login, token};
use crate::config::is_repo_name;
use crate::native_host;
use crate::plugin::{Act, CliReq, Cx, Req};

pub const USAGE: &str = "\
usage: magic palette plugin run kaihuman -- <command>
       login [--repo owner/name]
       logout
       native-host install <extension id>

The token comes from the GitHub CLI (a prerequisite, https://cli.github.com): log in with
`gh auth login` in a terminal (or `kh auth login`, which runs it). `login` checks that the token
can read the repository and makes it the one in use. `logout` removes the token an older palette
kept in the keyring; `gh auth logout` logs the GitHub CLI out. `native-host install` lets the
browser extension keep the same repository as the palette; the id is on chrome://extensions.

With the kh CLI: `kh auth login [--repo owner/name]`, `kh auth logout`, `kh auth status`,
`kh native-host install <extension id>`.";

#[derive(Debug, PartialEq)]
pub enum Cmd {
    Login { repo: Option<String> },
    Logout,
    InstallNativeHost { extension_id: String },
}

/// What `logout` says: the GitHub CLI stays logged in.
pub const LOGGED_OUT: &str = "Removed the token an older palette kept in the keyring, if any. \
                              The GitHub CLI is still logged in: `gh auth logout` logs it out.";

/// `Err` is a usage error.
pub fn parse(argv: &[String]) -> Result<Cmd, String> {
    let mut args = argv.iter().map(String::as_str);
    let cmd = match args.next() {
        Some("login") => {
            let mut repo = None;
            while let Some(arg) = args.next() {
                match arg {
                    "--repo" => {
                        repo = Some(args.next().ok_or("--repo needs owner/name")?.to_string())
                    }
                    other => return Err(format!("unexpected {other:?}\n\n{USAGE}")),
                }
            }
            if let Some(repo) = &repo
                && !is_repo_name(repo)
            {
                return Err(format!("{repo} is not an owner/name repository"));
            }
            return Ok(Cmd::Login { repo });
        }
        Some("logout") => Cmd::Logout,
        Some("native-host") => match (args.next(), args.next()) {
            (Some("install"), Some(id)) => Cmd::InstallNativeHost {
                extension_id: id.to_string(),
            },
            _ => {
                return Err(format!(
                    "native-host needs: install <extension id>\n\n{USAGE}"
                ));
            }
        },
        Some(other) => return Err(format!("unknown command {other:?}\n\n{USAGE}")),
        None => return Err(USAGE.to_string()),
    };
    match args.next() {
        Some(extra) => Err(format!("unexpected {extra:?}\n\n{USAGE}")),
        None => Ok(cmd),
    }
}

/// Hosts registered under the old name get moved to this binary; best effort, one line each.
fn migrate_native_host(cx: &Cx, req: &Req) {
    match std::env::current_exe()
        .map_err(|e| e.to_string())
        .and_then(|bin| native_host::migrate(&cx.env.config_home, &bin))
    {
        Ok(files) => {
            for f in files {
                req.cli_out(
                    Stream::Err,
                    &format!("native messaging host moved to {}", f.display()),
                );
            }
        }
        Err(e) => req.cli_out(
            Stream::Err,
            &format!("could not move the native messaging host: {e}"),
        ),
    }
}

/// `cli` request handler.
pub fn run(cx: &Cx, req: &Req, cli: &CliReq) -> Result<(), String> {
    let cmd = match parse(&cli.argv) {
        Ok(c) => c,
        Err(usage) => {
            req.cli_out(Stream::Err, &usage);
            req.done_code(2);
            return Ok(());
        }
    };
    migrate_native_host(cx, req);
    match cmd {
        Cmd::Login { repo } => {
            let msg = login::use_repo(cx, repo)?;
            req.cli_out(Stream::Out, &msg);
            req.done(None);
            Ok(())
        }
        Cmd::Logout => {
            token::forget_token(cx.secrets.as_ref())?;
            req.cli_out(Stream::Out, LOGGED_OUT);
            req.done(None);
            Ok(())
        }
        Cmd::InstallNativeHost { extension_id } => {
            let bin = std::env::current_exe()
                .map_err(|e| format!("could not tell where this binary is: {e}"))?;
            for file in native_host::install(&cx.env.config_home, &bin, &extension_id)? {
                req.cli_out(Stream::Out, &format!("Installed {}", file.display()));
            }
            req.cli_out(Stream::Out, "Reload the extension to connect it.");
            req.done(None);
            Ok(())
        }
    }
}

/// Follow-up `action` named `cli-…` (a prompt sent while answering a `cli` request): no command
/// sends one any more.
pub fn action(_cx: &Cx, _req: &Req, act: &Act) -> Result<(), String> {
    Err(format!("kaihuman: unknown action {}", act.action))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn args(a: &[&str]) -> Result<Cmd, String> {
        parse(&a.iter().map(|s| s.to_string()).collect::<Vec<_>>())
    }

    #[test]
    fn reads_login_with_an_optional_repository() {
        assert_eq!(args(&["login"]), Ok(Cmd::Login { repo: None }));
        assert_eq!(
            args(&["login", "--repo", "o/r"]),
            Ok(Cmd::Login {
                repo: Some("o/r".into())
            })
        );
        assert!(args(&["login", "--paste"]).is_err());
        assert!(args(&["login", "--repo"]).is_err());
        assert!(args(&["login", "--repo", "../x"]).is_err());
        assert_eq!(args(&["logout"]), Ok(Cmd::Logout));
        assert!(args(&["logout", "x"]).is_err());
        assert!(args(&[]).is_err());
        assert!(args(&["nope"]).is_err());
    }

    #[test]
    fn reads_the_native_host_commands() {
        assert_eq!(
            args(&["native-host", "install", "abc"]),
            Ok(Cmd::InstallNativeHost {
                extension_id: "abc".into()
            })
        );
        assert!(args(&["native-host"]).is_err());
    }
}
