//! Token chain (env > gh > legacy keyring), `login`, `logout`, the login action and the usage
//! errors, through the real loop. gh is always the fake one ([`FakeGh`]).

use palette_core::proto::{PluginMsg, Stream};
use palette_kaihuman::auth::token::{self, SecretStore, Source};
use palette_kaihuman::config::Settings;
use palette_kaihuman::plugin::Cx;
use serde_json::json;

use crate::fake_gh::FakeGh;
use crate::harness::{Kit, Plugin, REPO, TOKEN};

/// A kit with no token of its own; `gh` is the fake gh's binary when given.
fn kit(gh: Option<&FakeGh>) -> Kit {
    let mut kit = Kit::new();
    kit.env.token = None;
    kit.env.gh_bin = gh.map(FakeGh::bin_str);
    kit
}

fn start(kit: &Kit) -> Plugin {
    let p = Plugin::start(kit.setup());
    p.hello(&[]);
    p
}

fn cli(id: u64, argv: &[&str]) -> serde_json::Value {
    json!({"type": "cli", "id": id, "argv": argv, "tty": true, "cwd": "/"})
}

fn token_of(kit: &Kit) -> Result<(String, Source), String> {
    let (cx, _): (Cx, _) = kit.cx();
    cx.token_and_source()
}

fn printed(msgs: &[PluginMsg], needle: &str) -> bool {
    msgs.iter().any(|m| {
        matches!(m, PluginMsg::CliOut { stream: Stream::Out, text, .. } if text.contains(needle))
    })
}

fn error_text(msgs: &[PluginMsg]) -> String {
    match msgs.last() {
        Some(PluginMsg::Error { message, .. }) => message.clone(),
        other => panic!("an error expected: {other:?} in {msgs:?}"),
    }
}

#[test]
fn env_token_wins_over_gh() {
    let gh = FakeGh::new(Some("from-gh"), None);
    let mut kit = kit(Some(&gh));
    kit.env.token = Some(TOKEN.into());
    assert_eq!(token_of(&kit).unwrap(), (TOKEN.into(), Source::Env));
    assert_eq!(gh.calls(), "", "gh is not asked when the env has a token");
}

#[cfg(unix)]
#[test]
fn gh_token_is_used_when_the_env_has_none() {
    let gh = FakeGh::new(Some(TOKEN), None);
    let kit = kit(Some(&gh));
    kit.secrets
        .set(token::SERVICE, token::USER, "legacy")
        .unwrap();
    assert_eq!(token_of(&kit).unwrap(), (TOKEN.into(), Source::Gh));
    assert_eq!(gh.calls().trim(), "auth token");
}

#[cfg(unix)]
#[test]
fn a_failing_gh_falls_back_to_the_legacy_keyring_then_to_not_logged_in() {
    let gh = FakeGh::new(None, None);
    let kit = kit(Some(&gh));
    assert_eq!(token_of(&kit).unwrap_err(), token::NOT_LOGGED_IN);
    kit.secrets
        .set(token::SERVICE, token::USER, "legacy")
        .unwrap();
    assert_eq!(token_of(&kit).unwrap(), ("legacy".into(), Source::Keyring));
    // A missing gh binary is the same as a gh with no token.
    let mut kit = kit;
    kit.env.gh_bin = Some("/nonexistent/kh-test-gh".into());
    assert_eq!(token_of(&kit).unwrap(), ("legacy".into(), Source::Keyring));
}

#[test]
fn not_logged_in_points_at_gh_auth_login() {
    assert!(token::NOT_LOGGED_IN.contains("gh auth login"));
    assert!(token::NOT_LOGGED_IN.contains("kh auth login --repo owner/name"));
    assert!(palette_kaihuman::config::NO_REPO.contains("kh auth login --repo owner/name"));
}

#[cfg(unix)]
#[test]
fn login_checks_the_gh_token_and_stores_only_the_repo() {
    let gh = FakeGh::new(Some(TOKEN), None);
    let kit = kit(Some(&gh));
    std::fs::remove_file(kit.env.settings_file()).unwrap();
    let p = start(&kit);
    let msgs = p.ask(cli(1, &["login", "--repo", REPO]));
    assert!(
        matches!(msgs.last(), Some(PluginMsg::Done { code: None, .. })),
        "{msgs:?}"
    );
    assert!(printed(&msgs, "token from gh"), "{msgs:?}");
    assert!(printed(&msgs, REPO), "{msgs:?}");
    assert_eq!(Settings::load(&kit.env).repo().as_deref(), Some(REPO));
    assert_eq!(
        token::stored_secret(kit.secrets.as_ref(), token::USER).unwrap(),
        None,
        "no token is written to the keyring"
    );
    p.shutdown();
}

#[test]
fn login_without_any_token_says_to_run_gh_auth_login() {
    let kit = kit(None);
    let p = start(&kit);
    let e = error_text(&p.ask(cli(1, &["login"])));
    assert!(e.contains("gh auth login"), "{e}");
    p.shutdown();
}

#[test]
fn login_with_a_token_that_cannot_read_the_repo_keeps_the_old_choice() {
    let mut kit = kit(None);
    kit.env.token = Some("wrong".into());
    let p = start(&kit);
    let msgs = p.ask(cli(1, &["login", "--repo", "other/repo"]));
    error_text(&msgs);
    assert_eq!(Settings::load(&kit.env).repo().as_deref(), Some(REPO));
    p.shutdown();
}

#[test]
fn login_without_a_repository_asks_for_one() {
    let mut kit = kit(None);
    kit.env.token = Some(TOKEN.into());
    std::fs::remove_file(kit.env.settings_file()).unwrap();
    let p = start(&kit);
    let e = error_text(&p.ask(cli(1, &["login"])));
    assert!(e.contains("--repo owner/name"), "{e}");
    p.shutdown();
}

#[test]
fn logout_forgets_the_legacy_token_and_points_at_gh_auth_logout() {
    let kit = kit(None);
    for s in [token::SERVICE, token::OLD_SERVICE] {
        kit.secrets.set(s, token::USER, "legacy").unwrap();
    }
    let p = start(&kit);
    let msgs = p.ask(cli(1, &["logout"]));
    assert!(
        matches!(msgs.last(), Some(PluginMsg::Done { code: None, .. })),
        "{msgs:?}"
    );
    assert!(printed(&msgs, "gh auth logout"), "{msgs:?}");
    assert_eq!(
        token::stored_secret(kit.secrets.as_ref(), token::USER).unwrap(),
        None
    );
    p.shutdown();
}

#[test]
fn the_login_action_checks_and_reports_instead_of_opening_a_browser() {
    let mut kit = kit(None);
    let p = start(&kit);
    let e = error_text(&p.ask(json!({"type": "action", "id": 1, "action": "login"})));
    assert!(e.contains("gh auth login"), "{e}");
    p.shutdown();

    kit.env.token = Some(TOKEN.into());
    let p = start(&kit);
    let msgs = p.ask(json!({"type": "action", "id": 2, "action": "login"}));
    assert!(
        matches!(msgs.last(), Some(PluginMsg::Done { toast: Some(t), .. }) if t.contains(REPO) && t.contains("env")),
        "{msgs:?}"
    );
    assert!(
        !msgs.iter().any(|m| matches!(m, PluginMsg::Effect { .. })),
        "{msgs:?}"
    );
    p.shutdown();
}

#[test]
fn cli_follow_up_actions_are_unknown() {
    let kit = kit(None);
    let p = start(&kit);
    for action in ["cli-login-paste", "cli-nope"] {
        let e = error_text(&p.ask(json!({"type": "action", "id": 9, "action": action})));
        assert!(e.contains("unknown action"), "{e}");
    }
    p.shutdown();
}

#[test]
fn usage_errors_exit_2() {
    let kit = kit(None);
    let p = start(&kit);
    for argv in [
        &["nope"][..],
        &["login", "--repo"],
        &["login", "--repo", "../x"],
        &["login", "--paste"],
        &[],
    ] {
        let msgs = p.ask(cli(1, argv));
        assert!(
            matches!(msgs.last(), Some(PluginMsg::Done { code: Some(2), .. })),
            "{argv:?}: {msgs:?}"
        );
        assert!(msgs.iter().any(|m| matches!(
            m,
            PluginMsg::CliOut {
                stream: Stream::Err,
                ..
            }
        )));
    }
    p.shutdown();
}
