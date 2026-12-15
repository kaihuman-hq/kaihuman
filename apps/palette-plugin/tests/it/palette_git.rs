//! The palette on the git-clone store (local bare remote, no network): the first query starts
//! a background clone and answers from the API meanwhile; later reads come from the clone and
//! never wait on a fetch; a write commits locally and is pushed in the background; a push that
//! fails is a notification and the commit stays.

use std::time::{Duration, Instant};

use palette_core::proto::{Effect, PluginMsg};
use palette_kaihuman::store::git::{GitOpts, GitStore, remote_url};
use serde_json::json;

use crate::git_fixture::{Remote, git};
use crate::harness::{Kit, Plugin, REPO};

fn git_kit(files: &[(&str, &str)]) -> (Kit, Remote) {
    let mut kit = Kit::new();
    let remote = Remote::new(kit.dir.path(), REPO, files);
    kit.env.api_store = false;
    kit.env.git_base = Some(remote.base.display().to_string());
    kit.env.fresh_secs = Some(0);
    (kit, remote)
}

fn clone_dir(kit: &Kit) -> std::path::PathBuf {
    kit.env.clones_dir().join(REPO)
}

fn wait_for(what: &str, f: impl Fn() -> bool) {
    let end = Instant::now() + Duration::from_secs(10);
    while !f() {
        assert!(Instant::now() < end, "timed out waiting for {what}");
        std::thread::sleep(Duration::from_millis(20));
    }
}

fn start(kit: &Kit) -> Plugin {
    let p = Plugin::start(kit.setup());
    p.hello(&[]);
    p
}

fn titles(m: &[PluginMsg]) -> Vec<String> {
    match m.last() {
        Some(PluginMsg::Items { items, .. }) => items.iter().map(|i| i.title.clone()).collect(),
        other => panic!("not items: {other:?}"),
    }
}

fn query(p: &Plugin, id: u64, text: &str) -> Vec<PluginMsg> {
    p.ask(json!({"type":"query","id":id,"mode":"ideas","text":text,"submit":false,"main":false}))
}

fn new_idea(p: &Plugin, id: u64, title: &str) -> Vec<PluginMsg> {
    p.ask(json!({"type":"action","id":id,"action":"default","item":format!("ideas:new:{title}"),"inputs":{}}))
}

const IDEA: &str = "---\ntitle: Old one\nstatus: open\n---\n\n# Old one\n";

#[test]
fn clones_in_the_background_then_reads_and_writes_the_clone() {
    let (kit, remote) = git_kit(&[(".kh/ideas/old-one.md", IDEA)]);
    let p = start(&kit);
    // no clone yet: the API answers (the fake GitHub is empty), the clone starts behind it
    let m = query(&p, 1, "");
    assert!(!titles(&m).iter().any(|t| t.contains("Old one")), "{m:?}");
    wait_for("the clone", || {
        clone_dir(&kit).join(".kh/ideas/old-one.md").is_file()
    });
    let m = query(&p, 2, "");
    assert!(titles(&m).iter().any(|t| t.contains("Old one")), "{m:?}");

    let m = new_idea(&p, 3, "Dark mode");
    assert!(matches!(m.last(), Some(PluginMsg::Done { .. })), "{m:?}");
    wait_for("the push", || {
        remote.show(".kh/ideas/dark-mode.md").is_some()
    });
    assert_eq!(
        remote.log()[0],
        "kaihuman: idea dark-mode — new via the desktop palette"
    );
    assert!(
        kit.gh.file(".kh/ideas/dark-mode.md").is_none(),
        "not through the API"
    );
    p.close();
}

#[test]
fn a_remote_change_shows_after_the_background_fetch() {
    let (kit, remote) = git_kit(&[]);
    let url = remote_url(kit.env.git_base.as_deref(), REPO);
    GitStore::clone_into(&url, &clone_dir(&kit), GitOpts::default()).unwrap();
    let p = start(&kit);
    assert!(
        !titles(&query(&p, 1, ""))
            .iter()
            .any(|t| t.contains("Old one"))
    );
    remote.push_other(".kh/ideas/old-one.md", IDEA, "other: idea");
    // this query answers from the clone at once and starts the fetch
    query(&p, 2, "");
    wait_for("the fetch", || {
        clone_dir(&kit).join(".kh/ideas/old-one.md").is_file()
    });
    assert!(
        titles(&query(&p, 3, ""))
            .iter()
            .any(|t| t.contains("Old one"))
    );
    p.close();
}

#[test]
fn a_failed_background_push_notifies_and_keeps_the_commit() {
    let (kit, remote) = git_kit(&[]);
    let url = remote_url(kit.env.git_base.as_deref(), REPO);
    GitStore::clone_into(&url, &clone_dir(&kit), GitOpts::default()).unwrap();
    let away = kit.dir.path().join("away");
    std::fs::rename(&remote.base, &away).unwrap();
    let p = start(&kit);
    let m = new_idea(&p, 1, "Offline idea");
    assert!(matches!(m.last(), Some(PluginMsg::Done { .. })), "{m:?}");
    let mut notified = None;
    while let Some(m) = p.next_within(10_000) {
        if let PluginMsg::Effect {
            effect: Effect::Notify { title, body },
            ..
        } = m
        {
            notified = Some((title, body));
            break;
        }
    }
    let (title, body) = notified.expect("a notification");
    assert!(title.contains("not pushed"), "{title}");
    assert!(body.contains("Saved in the local clone"), "{body}");
    assert_eq!(
        git(&clone_dir(&kit), &["log", "-1", "--format=%s"]),
        "kaihuman: idea offline-idea — new via the desktop palette"
    );
    p.close();
}
