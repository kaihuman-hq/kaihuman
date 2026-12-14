//! The default store: a clone of a local bare repository (no network). Clone, read after a
//! remote change, write = pushed commit, offline write kept, real conflict = exit 4 with the
//! local commit kept, two processes on one clone and on two clones at once.

use crate::git_fixture::git;
use crate::harness::Kh;

#[test]
fn status_clone_and_read_after_a_remote_change() {
    let kh = Kh::git(&[("a.md", "one\n")]);
    let st = kh.run(&["status"]).ok().json();
    assert_eq!(
        (st["backend"].as_str(), st["source"].as_str()),
        (Some("git"), Some("palette.json"))
    );
    assert!(st["clone"].is_null(), "not cloned yet: {st}");
    assert_eq!(kh.run(&["repo", "status"]).code, 5);

    let c = kh.run(&["repo", "clone"]).ok().json();
    assert_eq!(
        (c["action"].as_str(), c["cloned"].as_bool()),
        (Some("repo.clone"), Some(true))
    );
    assert_eq!(c["dir"], kh.clone_dir().display().to_string());
    assert_eq!(kh.run(&["repo", "clone"]).ok().json()["cloned"], false);
    assert_eq!(kh.run(&["file", "cat", "a.md"]).ok().stdout, "one\n");

    kh.remote().push_other("a.md", "two\n", "other: a");
    assert_eq!(
        kh.run(&["file", "cat", "a.md"]).ok().stdout,
        "two\n",
        "fetched before the read"
    );
    let st = kh.run(&["repo", "status"]).ok().json();
    assert_eq!(
        (
            st["ahead"].as_u64(),
            st["behind"].as_u64(),
            st["branch"].as_str()
        ),
        (Some(0), Some(0), Some("main"))
    );
}

#[test]
fn a_write_clones_on_first_use_and_pushes_one_commit() {
    let kh = Kh::git(&[]);
    let o = kh.run(&["note", "add", "hello", "git"]).ok().json();
    let head = git(&kh.remote().bare, &["rev-parse", "main"]);
    let msg = git(&kh.remote().bare, &["log", "-1", "--format=%s", "main"]);
    assert!(!msg.is_empty() && msg != "seed", "{msg}");
    assert_eq!(git(&kh.clone_dir(), &["rev-parse", "HEAD"]), head);
    assert!(o["ok"].as_bool().unwrap_or(false), "{o}");
    // the fake GitHub API was never asked
    assert_eq!(kh.gh.requests().len(), 0);
    // --api: the explicit fallback still works over the API
    let st = kh.run(&["--api", "status"]).ok().json();
    assert_eq!(st["backend"], "github");
}

#[test]
fn freshness_window_from_the_env() {
    let mut kh = Kh::git(&[("a.md", "1")]);
    kh.run(&["repo", "clone"]).ok();
    kh.set("KH_FRESH_SECS", "3600");
    kh.remote().push_other("a.md", "2", "other");
    assert_eq!(
        kh.run(&["file", "cat", "a.md"]).ok().stdout,
        "1",
        "within the window"
    );
    let s = kh.run(&["repo", "sync"]).ok().json();
    assert_eq!(s["pulled"], 1);
    assert_eq!(kh.run(&["file", "cat", "a.md"]).ok().stdout, "2");
}

#[test]
fn offline_write_is_kept_then_a_real_conflict_exits_4_and_keeps_it() {
    let kh = Kh::git(&[("x.md", "base\n")]);
    kh.run(&["repo", "clone"]).ok();
    let base = kh.remote().base.clone();
    let away = kh.home.path().join("away");
    std::fs::rename(&base, &away).unwrap();
    let r = kh.run_stdin(&["file", "put", "x.md", "--stdin"], Some("mine\n"));
    assert_eq!(r.code, 1, "{r:?}");
    assert_eq!(r.error()["error"]["code"], "net");
    assert!(r.stderr.contains("local commit"), "{r:?}");
    std::fs::rename(&away, &base).unwrap();
    kh.remote().push_other("x.md", "theirs\n", "other: x");

    let r = kh.run(&["repo", "sync"]);
    assert_eq!(r.code, 4, "{r:?}");
    assert!(r.stderr.contains("kept"), "{r:?}");
    let r = kh.run_stdin(&["file", "put", "y.md", "--stdin"], Some("y\n"));
    assert_eq!(r.code, 4, "writes wait for the conflict: {r:?}");
    // the local commit is still there and unpushed; nothing was written over
    let log = git(&kh.clone_dir(), &["log", "--format=%s", "-2"]);
    assert!(log.lines().next().unwrap().contains("x.md"), "{log}");
    assert_eq!(
        std::fs::read_to_string(kh.clone_dir().join("x.md")).unwrap(),
        "mine\n"
    );
    assert_eq!(kh.remote().show("x.md").as_deref(), Some("theirs\n"));
    assert_eq!(kh.run(&["repo", "status"]).ok().json()["ahead"], 1);
    // reads still answer (a warning on stderr)
    let r = kh.run(&["file", "cat", "x.md"]).ok();
    assert_eq!(r.stdout, "mine\n");
    assert!(r.stderr.contains("warning"), "{r:?}");
}

fn notes_on_the_remote(kh: &Kh) -> usize {
    git(&kh.remote().bare, &["log", "--format=%s", "main"])
        .lines()
        .filter(|l| *l != "seed")
        .count()
}

#[test]
fn two_processes_on_one_clone_and_on_two_clones() {
    let kh = Kh::git(&[]);
    kh.run(&["repo", "clone"]).ok();
    let other = kh.home.path().join("clones-b");
    let other = other.to_str().unwrap();
    std::thread::scope(|s| {
        for w in 0..4 {
            let kh = &kh;
            s.spawn(move || {
                for i in 0..3 {
                    let text = format!("w{w} n{i}");
                    // half of the writers use a second clone of the same remote
                    let r = if w % 2 == 0 {
                        kh.run(&["note", "add", &text])
                    } else {
                        kh.run_with(&[("KH_CLONES_DIR", other)], &["note", "add", &text])
                    };
                    assert_eq!(r.code, 0, "{r:?}");
                }
            });
        }
    });
    assert_eq!(notes_on_the_remote(&kh), 12);
    kh.run(&["repo", "sync"]).ok();
    let l = kh.run(&["note", "list"]).ok().lines();
    assert_eq!(l.len(), 12, "{l:?}");
}
