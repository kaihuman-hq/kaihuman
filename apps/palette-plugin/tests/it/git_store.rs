//! The git-clone store against local bare repositories: clone, read after a remote change,
//! write = pushed commit, push rejection → rebase + retry, same-line race → re-apply, a real
//! conflict keeps the local commit (exit 4), offline write kept and pushed by `sync`.

use std::time::Duration;

use palette_kaihuman::store::git::{GitOpts, GitStore, RETRIED_REF, SyncMode, remote_url};
use palette_kaihuman::store::{Base, Change, Store};

use crate::git_fixture::{Remote, git};

const REPO: &str = "me/notes";

fn opts(mode: SyncMode) -> GitOpts {
    GitOpts {
        fresh: Duration::ZERO,
        mode,
        ..GitOpts::default()
    }
}

fn setup(files: &[(&str, &str)]) -> (tempfile::TempDir, Remote, GitStore) {
    let t = tempfile::tempdir().unwrap();
    let r = Remote::new(t.path(), REPO, files);
    let url = remote_url(Some(r.base.to_str().unwrap()), REPO);
    let s = GitStore::clone_into(
        &url,
        &t.path().join("clone/me/notes"),
        opts(SyncMode::Inline),
    )
    .unwrap();
    (t, r, s)
}

fn append(
    line: &'static str,
) -> impl Fn(Option<&[u8]>) -> Result<Vec<u8>, palette_kaihuman::error::KhError> {
    move |old| {
        let mut v = old.unwrap_or_default().to_vec();
        v.extend_from_slice(line.as_bytes());
        Ok(v)
    }
}

#[test]
fn clones_and_reads_after_a_remote_change() {
    let (_t, r, s) = setup(&[("a.md", "1\n")]);
    assert_eq!(s.kind(), "git");
    assert_eq!(s.branch(), "main");
    assert_eq!(s.read("a.md").unwrap().unwrap().text().unwrap(), "1\n");
    r.push_other("a.md", "2\n", "other: a");
    r.push_other("b/c.md", "x", "other: c");
    assert_eq!(s.read("a.md").unwrap().unwrap().text().unwrap(), "2\n");
    let paths: Vec<_> = s.tree().unwrap().into_iter().map(|e| e.path).collect();
    assert_eq!(paths, ["a.md", "b/c.md"]);
}

#[test]
fn freshness_window_skips_the_fetch() {
    let t = tempfile::tempdir().unwrap();
    let r = Remote::new(t.path(), REPO, &[("a.md", "1")]);
    let url = remote_url(Some(r.base.to_str().unwrap()), REPO);
    let o = GitOpts {
        fresh: Duration::from_secs(3600),
        ..GitOpts::default()
    };
    let s = GitStore::clone_into(&url, &t.path().join("c"), o).unwrap();
    r.push_other("a.md", "2", "other");
    assert_eq!(
        s.read("a.md").unwrap().unwrap().text().unwrap(),
        "1",
        "fresh: no fetch"
    );
    assert_eq!(s.sync().unwrap().pulled, 1);
    assert_eq!(s.read("a.md").unwrap().unwrap().text().unwrap(), "2");
}

#[test]
fn a_write_is_one_pushed_commit_with_the_op_message() {
    let (_t, r, s) = setup(&[]);
    let c = s
        .commit(
            &[
                Change::put("x.md", "1", Base::Absent),
                Change::put("y/z.md", "2", Base::Absent),
            ],
            "kaihuman: two files",
        )
        .unwrap();
    assert_eq!(c.paths, ["x.md", "y/z.md"]);
    assert_eq!(
        c.sha.as_deref(),
        Some(git(&r.bare, &["rev-parse", "main"]).as_str())
    );
    assert_eq!(r.log()[0], "kaihuman: two files");
    assert_eq!(r.show("y/z.md").as_deref(), Some("2"));
    let st = s.status().unwrap();
    assert_eq!((st.ahead, st.behind, st.dirty), (0, 0, 0));
    // a stale base is refused before anything is written
    let stale = Change::put("x.md", "3", Base::Absent);
    assert_eq!(s.commit(&[stale], "m").unwrap_err().code(), "conflict");
    assert_eq!(r.log().len(), 2);
}

#[test]
fn a_rejected_push_rebases_and_retries() {
    let (_t, r, s) = setup(&[("a.md", "a\n")]);
    let other = std::sync::Mutex::new(Some(()));
    let r2 = Remote {
        base: r.base.clone(),
        bare: r.bare.clone(),
        other: r.other.clone(),
    };
    s.set_before_push(Box::new(move || {
        if other.lock().unwrap().take().is_some() {
            r2.push_other("other.md", "o", "other: raced");
        }
    }));
    s.edit("mine.md", "kaihuman: mine", &append("m\n")).unwrap();
    assert_eq!(r.log()[..2], ["kaihuman: mine", "other: raced"]);
    assert_eq!(r.show("other.md").as_deref(), Some("o"));
}

#[test]
fn a_same_line_race_re_applies_the_op_on_the_new_content() {
    let (_t, r, s) = setup(&[("todo.md", "- one\n")]);
    let once = std::sync::Mutex::new(Some(()));
    let r2 = Remote {
        base: r.base.clone(),
        bare: r.bare.clone(),
        other: r.other.clone(),
    };
    s.set_before_push(Box::new(move || {
        if once.lock().unwrap().take().is_some() {
            r2.push_other("todo.md", "- one\n- theirs\n", "other: theirs");
        }
    }));
    s.edit("todo.md", "kaihuman: mine", &append("- mine\n"))
        .unwrap();
    assert_eq!(
        r.show("todo.md").as_deref(),
        Some("- one\n- theirs\n- mine\n")
    );
    assert_eq!(r.log()[..2], ["kaihuman: mine", "other: theirs"]);
    // the dropped first attempt stays reachable
    assert!(!git(s.root(), &["rev-parse", RETRIED_REF]).is_empty());
}

#[test]
fn a_conflict_that_stays_keeps_the_local_commit() {
    let (_t, r, s) = setup(&[("todo.md", "- one\n")]);
    let n = std::sync::Mutex::new(0);
    let r2 = Remote {
        base: r.base.clone(),
        bare: r.bare.clone(),
        other: r.other.clone(),
    };
    s.set_before_push(Box::new(move || {
        let mut n = n.lock().unwrap();
        *n += 1;
        r2.push_other("todo.md", &format!("- one\n- theirs {n}\n"), "other");
    }));
    let e = s
        .edit("todo.md", "kaihuman: mine", &append("- mine\n"))
        .unwrap_err();
    assert_eq!((e.code(), e.exit_code()), ("conflict", 4), "{e}");
    assert!(e.message().contains("kept"), "{e}");
    assert_eq!(
        git(s.root(), &["log", "-1", "--format=%s"]),
        "kaihuman: mine"
    );
    assert_eq!(s.status().unwrap().ahead, 1);
    assert!(!r.log().contains(&"kaihuman: mine".to_string()));
    // reads still answer from the clone, and the next write refuses until resolved
    assert!(
        s.read("todo.md")
            .unwrap()
            .unwrap()
            .text()
            .unwrap()
            .contains("mine")
    );
    let again = s.edit("x.md", "kaihuman: x", &append("x")).unwrap_err();
    assert_eq!(again.exit_code(), 4);
}

#[test]
fn an_offline_write_is_kept_and_pushed_by_sync() {
    let (t, r, s) = setup(&[]);
    let away = t.path().join("away");
    std::fs::rename(&r.base, &away).unwrap();
    let e = s
        .edit("n.md", "kaihuman: offline", &append("x"))
        .unwrap_err();
    assert_eq!(e.code(), "net", "{e}");
    assert!(e.message().contains("local commit"), "{e}");
    assert_eq!(s.read("n.md").unwrap().unwrap().text().unwrap(), "x");
    std::fs::rename(&away, &r.base).unwrap();
    let done = s.sync().unwrap();
    assert_eq!(done.pushed, 1);
    assert_eq!(r.log()[0], "kaihuman: offline");
}

#[test]
fn background_mode_commits_without_the_network() {
    let t = tempfile::tempdir().unwrap();
    let r = Remote::new(t.path(), REPO, &[("a.md", "1")]);
    let url = remote_url(Some(r.base.to_str().unwrap()), REPO);
    let s = GitStore::clone_into(&url, &t.path().join("c"), opts(SyncMode::Background)).unwrap();
    r.push_other("a.md", "2", "other");
    assert_eq!(
        s.read("a.md").unwrap().unwrap().text().unwrap(),
        "1",
        "no fetch on read"
    );
    let c = s.edit("b.md", "kaihuman: b", &append("b")).unwrap();
    assert!(c.sha.is_some());
    assert_eq!(r.log()[0], "other", "not pushed yet");
    let done = s.sync().unwrap();
    assert_eq!((done.pulled, done.pushed), (1, 1));
    assert_eq!(r.log()[0], "kaihuman: b");
    assert_eq!(s.read("a.md").unwrap().unwrap().text().unwrap(), "2");
}

#[test]
fn refuses_a_folder_that_is_not_a_clone() {
    let t = tempfile::tempdir().unwrap();
    std::fs::write(t.path().join("f"), "x").unwrap();
    let e = GitStore::clone_into("/nonexistent.git", t.path(), GitOpts::default())
        .err()
        .unwrap();
    assert_eq!(e.code(), "usage", "{e}");
}
