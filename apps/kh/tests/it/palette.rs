//! Palette plan lane B: `kh palette serve` (the plugin process), argv 1 `chrome-extension://…`
//! (native host) and `kh native-host install`.

use std::collections::BTreeMap;

use serde_json::{Value, json};

use crate::harness::{Kh, Run};

fn hello(v: u64) -> Value {
    json!({
        "type": "hello", "v": v, "host": "magic-palette/test", "locale": "en",
        "dirs": {"config": "/c", "data": "/d", "state": "/s", "cache": "/k"}, "caps": [],
    })
}

fn query(id: u64, mode: &str, text: &str) -> Value {
    json!({"type": "query", "id": id, "mode": mode, "text": text})
}

fn serve(kh: &Kh, msgs: &[Value]) -> Run {
    let input: String = msgs.iter().map(|m| format!("{m}\n")).collect();
    kh.run_stdin(&["palette", "serve"], Some(&input))
}

/// `items` with `more:false`, `prompt`, `detail`, `done`, `preview` or `error` with an id.
fn terminal_id(m: &Value) -> Option<u64> {
    let id = m["id"].as_u64()?;
    let end = match m["type"].as_str()? {
        "items" => m["more"] != json!(true),
        "prompt" | "detail" | "done" | "preview" | "error" => true,
        _ => false,
    };
    end.then_some(id)
}

fn terminals(r: &Run) -> BTreeMap<u64, usize> {
    let mut n = BTreeMap::new();
    for m in r.lines() {
        if let Some(id) = terminal_id(&m) {
            *n.entry(id).or_default() += 1;
        }
    }
    n
}

#[test]
fn serve_answers_hello_with_ready_and_each_query_once() {
    let kh = Kh::new();
    let r = serve(
        &kh,
        &[
            hello(1),
            query(1, "bookmarks", ""),
            query(2, "ideas", ""),
            json!({"type": "shutdown"}),
        ],
    )
    .ok();
    let lines = r.lines();
    assert_eq!(lines[0]["type"], "ready", "{r:?}");
    assert_eq!(lines[0]["v"], 1);
    assert_eq!(terminals(&r), BTreeMap::from([(1, 1), (2, 1)]), "{r:?}");
}

#[test]
fn serve_without_a_token_answers_with_an_error_for_the_id() {
    let mut kh = Kh::new();
    kh.token = None;
    let r = serve(&kh, &[hello(1), query(7, "bookmarks", "")]).ok();
    let lines = r.lines();
    assert_eq!(lines[0]["type"], "ready", "{r:?}");
    assert_eq!(terminals(&r), BTreeMap::from([(7, 1)]), "{r:?}");
    let err = lines.iter().find(|m| m["id"] == 7).unwrap();
    assert_eq!(err["type"], "error", "{err}");
    assert!(err["message"].as_str().unwrap().contains("Not logged in"));
}

#[test]
fn serve_refuses_another_protocol_version() {
    let kh = Kh::new();
    let r = serve(&kh, &[hello(2), query(1, "bookmarks", "")]);
    assert_eq!(r.code, 2, "{r:?}");
    let lines = r.lines();
    assert_eq!(lines.len(), 1, "{r:?}");
    assert_eq!(lines[0]["type"], "error");
    assert!(lines[0].get("id").is_none());
    assert!(lines[0]["message"].as_str().unwrap().contains("protocol 1"));
}

#[test]
fn serve_exits_cleanly_on_empty_stdin() {
    let r = Kh::new().run_stdin(&["palette", "serve"], Some("")).ok();
    assert!(r.stdout.is_empty(), "{r:?}");
}

#[test]
fn chrome_extension_origin_runs_the_native_host() {
    let kh = Kh::new();
    // EOF at once: nothing to answer, clean exit.
    let r = kh.run(&["chrome-extension://abc/"]).ok();
    assert!(r.stdout.is_empty(), "{r:?}");
    // One length-prefixed message (Chrome's framing) gets one framed answer.
    let body = "{}";
    let mut input = String::from_utf8((body.len() as u32).to_ne_bytes().to_vec()).unwrap();
    input.push_str(body);
    let r = kh
        .run_stdin(&["chrome-extension://abc/", "0"], Some(&input))
        .ok();
    let answer: Value = serde_json::from_str(&r.stdout[4..]).unwrap();
    assert!(
        answer["error"]
            .as_str()
            .unwrap()
            .contains("Malformed message"),
        "{answer}"
    );
}

const EXT: &str = "abcdefghijklmnopabcdefghijklmnop";

#[test]
fn native_host_install_writes_manifests_pointing_at_kh() {
    let kh = Kh::new();
    let config = kh.home.path().join("config");
    std::fs::create_dir_all(config.join("chromium")).unwrap();
    std::fs::create_dir_all(config.join("google-chrome")).unwrap();
    let r = kh.run(&["native-host", "install", EXT]).ok();
    let o = r.json();
    assert_eq!(o["action"], "native_host.install", "{o}");
    assert_eq!(o["files"].as_array().unwrap().len(), 2, "{o}");
    let kh_bin = std::fs::canonicalize(env!("CARGO_BIN_EXE_kh")).unwrap();
    for browser in ["chromium", "google-chrome"] {
        let file = config
            .join(browser)
            .join("NativeMessagingHosts/com.kaihuman.palette.json");
        let m: Value = serde_json::from_str(&std::fs::read_to_string(&file).unwrap()).unwrap();
        let path = std::fs::canonicalize(m["path"].as_str().unwrap()).unwrap();
        assert_eq!(path, kh_bin, "{m}");
        assert_eq!(
            m["allowed_origins"],
            json!([format!("chrome-extension://{EXT}/")])
        );
    }
}

#[test]
fn native_host_install_errors() {
    let kh = Kh::new();
    let bad = kh.run(&["native-host", "install", "nope"]);
    assert_eq!(
        (bad.code, bad.error()["error"]["code"].as_str()),
        (6, Some("invalid"))
    );
    let none = kh.run(&["native-host", "install", EXT]);
    assert_eq!(none.code, 5, "{none:?}");
    let dry = kh.run(&["native-host", "install", EXT, "--dry-run"]);
    assert_eq!(dry.code, 2, "{dry:?}");
    assert_eq!(kh.run(&["native-host"]).code, 2);
}
