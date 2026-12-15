//! `palette-index.toml` (the marketplace index at the repo root) must describe
//! `plugins/kaihuman` as it is: `magic palette plugin install` refuses a directory whose sha256
//! differs, so a forgotten update breaks every install.

use std::path::{Path, PathBuf};

use palette_core::host::hash;
use palette_core::manifest::{self, Runtime};
use palette_core::proto::PluginMsg;

fn root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../..")
}

fn runtime_name(r: Runtime) -> &'static str {
    match r {
        Runtime::Declarative => "declarative",
        Runtime::Exec => "exec",
        Runtime::Bundled => "bundled",
    }
}

#[test]
fn index_entry_matches_the_plugin_directory() {
    let root = root();
    let dir = root.join("plugins/kaihuman");
    let (m, issues) =
        manifest::load(&std::fs::read_to_string(dir.join("plugin.toml")).unwrap()).unwrap();
    assert!(issues.is_empty(), "plugin.toml lint: {issues:?}");

    let index: toml::Table =
        toml::from_str(&std::fs::read_to_string(root.join("palette-index.toml")).unwrap()).unwrap();
    assert_eq!(index["schema"].as_integer(), Some(1));
    let entries = index["plugin"].as_array().unwrap();
    assert_eq!(entries.len(), 1, "one plugin: kaihuman");
    let e = entries[0].as_table().unwrap();
    let field = |k: &str| e[k].as_str().unwrap().to_string();

    assert_eq!(field("name"), m.name);
    assert_eq!(field("path"), "plugins/kaihuman");
    assert_eq!(field("version"), m.version);
    assert_eq!(field("summary"), m.summary);
    assert_eq!(field("runtime"), runtime_name(m.runtime));
    assert_eq!(m.runtime, Runtime::Exec);

    let actual = hash::dir_sha256(&dir).unwrap();
    assert_eq!(
        field("sha256"),
        actual,
        "plugins/kaihuman changed: set sha256 = \"{actual}\" in palette-index.toml (and bump \
         version in both files when users should update)"
    );
}

/// With no `kh` on PATH, run.sh must still answer protocol v1: `ready`, then one terminal error
/// per request id.
#[cfg(unix)]
#[test]
fn run_sh_without_kh_answers_protocol_lines() {
    use std::io::Write;
    use std::process::{Command, Stdio};

    let script = root().join("plugins/kaihuman/run.sh");
    let mut child = Command::new("/bin/sh")
        .arg(&script)
        .env("PATH", "/usr/bin:/bin")
        .env_remove("KH_BIN")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    let lines = [
        r#"{"type":"hello","v":1,"host":"t","locale":"en","dirs":{"data":"/d","config":"/c","cache":"/k","state":"/s"},"caps":[]}"#,
        r#"{"type":"query","id":7,"mode":"bookmarks","text":"x","submit":false,"main":true}"#,
        r#"{"type":"cancel","id":7}"#,
        r#"{"type":"action","id":8,"action":"default","item":"a"}"#,
        r#"{"type":"shutdown"}"#,
    ];
    let mut stdin = child.stdin.take().unwrap();
    for l in lines {
        assert!(
            palette_core::proto::decode_host(l).is_ok(),
            "bad fixture {l}"
        );
        writeln!(stdin, "{l}").unwrap();
    }
    drop(stdin);
    let out = child.wait_with_output().unwrap();
    let text = String::from_utf8(out.stdout).unwrap();
    let msgs: Vec<PluginMsg> = text
        .lines()
        .map(|l| palette_core::proto::decode_plugin(l).unwrap_or_else(|e| panic!("{l}: {e}")))
        .collect();
    assert!(matches!(msgs[0], PluginMsg::Ready { v: 1, .. }), "{msgs:?}");
    let errs: Vec<(Option<u64>, &str)> = msgs[1..]
        .iter()
        .map(|m| match m {
            PluginMsg::Error { id, message } => (*id, message.as_str()),
            m => panic!("unexpected {m:?}"),
        })
        .collect();
    assert_eq!(errs.len(), 2, "{msgs:?}");
    assert_eq!(errs[0].0, Some(7));
    assert_eq!(errs[1].0, Some(8));
    assert!(errs[0].1.starts_with("install kh:"));
}
