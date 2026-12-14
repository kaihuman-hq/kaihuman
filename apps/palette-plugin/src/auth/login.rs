//! Logging in is the GitHub CLI's job (`gh auth login`, a prerequisite): kh and the palette only
//! check that the token reaches a repository and remember that repository. The palette cannot run
//! `gh auth login` itself (it needs a terminal), so its login action and `[cli] login` check and
//! point there.

use crate::config::Settings;
use crate::gh::client::Client;
use crate::plugin::Cx;

/// Checks that the token (env, gh, legacy keyring) can read the repository, then makes it the
/// one in use. The repository is the one asked for, else the one in use. Stores no token.
pub fn use_repo(cx: &Cx, requested: Option<String>) -> Result<String, String> {
    let mut settings = Settings::load(&cx.env);
    let repo = requested
        .or_else(|| settings.repo())
        .ok_or("No repository to log in to — pass one: login --repo owner/name")?;
    let (token, source) = cx.token_and_source()?;
    Client::new(&cx.env.api, &token, &repo).can_read_repo()?;
    settings.use_repo(&repo, cx.now_ms());
    settings.save(&cx.env)?;
    Ok(format!(
        "Logged in (token from {}); the palette now works on {repo}.",
        source.as_str()
    ))
}
