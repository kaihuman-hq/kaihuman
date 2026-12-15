//! T0: `kh auth` with the fake GitHub, a fake gh and a secrets file (never the real gh or
//! keyring).

use crate::fake_gh::FakeGh;
use crate::harness::{Kh, REPO, TOKEN};

/// No env token; gh is `gh` (fake) when given.
fn kh(gh: Option<&FakeGh>) -> Kh {
    let mut kh = Kh::bare();
    kh.token = None;
    if let Some(gh) = gh {
        kh.set("KH_GH_BIN", &gh.bin_str());
    }
    kh
}

fn status_source(kh: &Kh) -> (i32, serde_json::Value) {
    let r = kh.run(&["auth", "status"]);
    (r.code, r.lines()[0]["source"].clone())
}

#[test]
fn login_without_gh_is_the_prerequisite_error() {
    let kh = kh(None);
    let r = kh.run(&["auth", "login", "--repo", REPO]);
    assert_eq!(
        (r.code, r.error()["error"]["code"].as_str()),
        (3, Some("auth"))
    );
    let msg = r.error()["error"]["message"].as_str().unwrap().to_string();
    assert!(msg.contains("https://cli.github.com"), "{msg}");
    assert!(!kh.settings_file().exists());
}

#[cfg(unix)]
#[test]
fn login_runs_gh_auth_login_then_stores_only_the_repo() {
    let gh = FakeGh::new(None, Some(TOKEN));
    let kh = kh(Some(&gh));
    assert_eq!(status_source(&kh), (3, "none".into()));

    let o = kh.run(&["auth", "login", "--repo", REPO]).ok().json();
    assert_eq!(
        (o["action"].as_str(), o["repo"].as_str()),
        (Some("auth.login"), Some(REPO))
    );
    assert!(
        o["message"].as_str().unwrap().contains("token from gh"),
        "{o}"
    );
    assert!(gh.calls().contains("auth login"), "{}", gh.calls());
    assert!(!kh.secrets_file().exists(), "kh writes no token");

    let s = kh.run(&["auth", "status"]).ok().json();
    assert_eq!(
        (s["source"].as_str(), s["repo_access"].as_bool()),
        (Some("gh"), Some(true))
    );
    assert_eq!(kh.run(&["status"]).ok().json()["token"], "gh");
}

#[cfg(unix)]
#[test]
fn login_skips_gh_auth_login_when_gh_has_a_token() {
    let gh = FakeGh::new(Some(TOKEN), None);
    let kh = kh(Some(&gh));
    kh.run(&["auth", "login", "--repo", REPO]).ok();
    assert!(!gh.calls().contains("auth login"), "{}", gh.calls());
}

#[cfg(unix)]
#[test]
fn a_failed_gh_login_or_a_token_that_cannot_read_the_repo_is_exit_3() {
    let gh = FakeGh::new(None, None);
    let kh1 = kh(Some(&gh));
    assert_eq!(kh1.run(&["auth", "login", "--repo", REPO]).code, 3);

    let gh = FakeGh::new(Some("wrong"), None);
    let kh2 = kh(Some(&gh));
    let r = kh2.run(&["auth", "login", "--repo", REPO]);
    assert_eq!(
        (r.code, r.error()["error"]["code"].as_str()),
        (3, Some("auth"))
    );
    assert!(!kh2.settings_file().exists());
}

#[cfg(unix)]
#[test]
fn status_reports_env_over_gh_then_the_legacy_keyring() {
    let gh = FakeGh::new(Some(TOKEN), None);
    let mut kh = kh(Some(&gh));
    kh.write_settings(&format!(r#"{{"repo":"{REPO}"}}"#));
    kh.token = Some(TOKEN.into());
    assert_eq!(status_source(&kh), (0, "env".into()));
    kh.token = None;
    assert_eq!(status_source(&kh), (0, "gh".into()));

    let failing = FakeGh::new(None, None);
    kh.set("KH_GH_BIN", &failing.bin_str());
    assert_eq!(status_source(&kh), (3, "none".into()));
    std::fs::write(
        kh.secrets_file(),
        format!(r#"{{"kaihuman-palette/github-token":"{TOKEN}"}}"#),
    )
    .unwrap();
    assert_eq!(status_source(&kh), (0, "keyring".into()));
}

#[test]
fn logout_removes_the_legacy_token_and_points_at_gh_auth_logout() {
    let mut kh = kh(None);
    kh.write_settings(&format!(r#"{{"repo":"{REPO}"}}"#));
    std::fs::write(
        kh.secrets_file(),
        format!(r#"{{"kaihuman-palette/github-token":"{TOKEN}"}}"#),
    )
    .unwrap();
    assert_eq!(status_source(&kh), (0, "keyring".into()));
    let o = kh.run(&["auth", "logout"]).ok().json();
    assert!(
        o["note"].as_str().unwrap().contains("gh auth logout"),
        "{o}"
    );
    assert_eq!(status_source(&kh), (3, "none".into()));
    kh.token = Some(TOKEN.into());
    let o = kh.run(&["auth", "logout"]).ok().json();
    assert!(
        o["note"]
            .as_str()
            .unwrap()
            .contains("KAIHUMAN_GITHUB_TOKEN"),
        "{o}"
    );
}

#[test]
fn a_repo_the_token_cannot_see_is_exit_3() {
    let kh = Kh::new();
    let r = kh.run(&["--repo", "other/repo", "auth", "status"]);
    assert_eq!(r.code, 3);
    assert_eq!(r.lines()[0]["repo_access"], false);
}

#[test]
fn paste_is_gone() {
    let kh = Kh::bare();
    assert_eq!(
        kh.run_stdin(&["auth", "login", "--paste"], Some("tok\n"))
            .code,
        2
    );
}

/// Regression: without a Secret Service (none running, as on many gh-only Linux desktops)
/// `kh auth logout` failed with "could not remove the token"; there is nothing to remove.
#[cfg(target_os = "linux")]
#[test]
fn logout_without_a_secret_service_succeeds() {
    let mut kh = Kh::bare();
    let run_dir = kh.home.path().display().to_string();
    let bus = format!("unix:path={run_dir}/no-bus");
    kh.unset("KH_TEST_SECRETS")
        .set("DBUS_SESSION_BUS_ADDRESS", &bus)
        .set("XDG_RUNTIME_DIR", &run_dir);
    let o = kh.run(&["auth", "logout"]).ok().json();
    assert!(
        o["note"].as_str().unwrap().contains("gh auth logout"),
        "{o}"
    );
}
