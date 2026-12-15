//! `kh update` and `kh doctor` on a copy of the built kh, against a fake release server (a thread
//! answering `KH_API_URL` and `KH_DOWNLOAD_BASE`). Never the real GitHub.

use std::collections::HashMap;
use std::io::{BufRead, BufReader, Write};
use std::net::TcpListener;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Arc;

use sha2::{Digest, Sha256};

fn target() -> &'static str {
    match (std::env::consts::OS, std::env::consts::ARCH) {
        ("linux", "x86_64") => "x86_64-unknown-linux-musl",
        ("linux", "aarch64") => "aarch64-unknown-linux-musl",
        ("macos", "x86_64") => "x86_64-apple-darwin",
        _ => "aarch64-apple-darwin",
    }
}

/// Serves `routes` (path -> body; anything else 404) until the test process ends.
fn serve(routes: HashMap<String, Vec<u8>>) -> String {
    let l = TcpListener::bind("127.0.0.1:0").unwrap();
    let base = format!("http://{}", l.local_addr().unwrap());
    let routes = Arc::new(routes);
    std::thread::spawn(move || {
        for s in l.incoming() {
            let Ok(mut s) = s else { continue };
            let mut r = BufReader::new(s.try_clone().unwrap());
            let mut first = String::new();
            let _ = r.read_line(&mut first);
            loop {
                let mut h = String::new();
                if r.read_line(&mut h).unwrap_or(0) == 0 || h == "\r\n" {
                    break;
                }
            }
            let path = first.split_whitespace().nth(1).unwrap_or("/").to_string();
            let (status, body) = match routes.get(&path) {
                Some(b) => ("200 OK", b.clone()),
                None => ("404 Not Found", b"not found".to_vec()),
            };
            let _ = write!(
                s,
                "HTTP/1.1 {status}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                body.len()
            );
            let _ = s.write_all(&body);
        }
    });
    base
}

fn targz(dir: &str, data: &[u8]) -> Vec<u8> {
    let gz = flate2::write::GzEncoder::new(Vec::new(), flate2::Compression::fast());
    let mut b = tar::Builder::new(gz);
    let mut h = tar::Header::new_gnu();
    h.set_size(data.len() as u64);
    h.set_mode(0o755);
    h.set_cksum();
    b.append_data(&mut h, format!("{dir}/kh"), data).unwrap();
    b.into_inner().unwrap().finish().unwrap()
}

fn hex(data: &[u8]) -> String {
    Sha256::digest(data)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}

/// A fake release `kh-v<version>` whose `kh` prints `fake kh`; `sha` overrides its checksum.
fn release(version: &str, sha: Option<&str>) -> (String, HashMap<String, Vec<u8>>) {
    let name = format!("kh-{version}-{}", target());
    let archive = targz(&name, b"#!/bin/sh\necho fake kh\n");
    let sum = sha.map_or_else(|| hex(&archive), str::to_string);
    let list = format!(
        r#"[{{"tag_name":"cli-v99.0.0"}},{{"tag_name":"kh-v{version}"}},{{"tag_name":"kh-v0.0.1"}}]"#
    );
    let mut routes = HashMap::new();
    routes.insert("/releases".to_string(), list.into_bytes());
    routes.insert(
        format!("/dl/kh-v{version}/{name}.tar.gz.sha256"),
        format!("{sum}  {name}.tar.gz\n").into_bytes(),
    );
    routes.insert(format!("/dl/kh-v{version}/{name}.tar.gz"), archive);
    (name, routes)
}

/// A copy of the built kh in a temp dir (the update replaces the copy, never the build).
fn copy_kh() -> (tempfile::TempDir, PathBuf) {
    let d = tempfile::tempdir().unwrap();
    let exe = d.path().join("kh");
    std::fs::copy(env!("CARGO_BIN_EXE_kh"), &exe).unwrap();
    (d, exe)
}

fn kh(exe: &Path, base: &str, args: &[&str]) -> std::process::Output {
    let mut tries = 0;
    loop {
        let out = Command::new(exe)
            .args(args)
            .env_clear()
            .env("PATH", std::env::var("PATH").unwrap_or_default())
            .env("HOME", exe.parent().unwrap())
            .env("KH_API_URL", format!("{base}/releases"))
            .env("KH_DOWNLOAD_BASE", format!("{base}/dl"))
            .env("KH_GH_BIN", exe.parent().unwrap().join("no-gh"))
            .output();
        match out {
            // Linux: a child forked by a parallel test can still hold the write fd of the binary
            // copy just made, so exec fails with ETXTBSY until that child execs or exits.
            Err(e) if e.kind() == std::io::ErrorKind::ExecutableFileBusy && tries < 50 => {
                tries += 1;
                std::thread::sleep(std::time::Duration::from_millis(20));
            }
            r => return r.unwrap(),
        }
    }
}

fn json(o: &std::process::Output) -> serde_json::Value {
    let s = String::from_utf8_lossy(&o.stdout);
    serde_json::from_str(s.trim()).unwrap_or_else(|e| panic!("{e}: {o:?}"))
}

#[test]
fn check_reports_the_newest_kh_release_only() {
    let (_, routes) = release("9.9.9", None);
    let base = serve(routes);
    let (_d, exe) = copy_kh();
    let o = kh(&exe, &base, &["update", "--check"]);
    assert!(o.status.success(), "{o:?}");
    let v = json(&o);
    assert_eq!(v["latest"], "9.9.9");
    assert_eq!(v["update_available"], true);
    assert_eq!(v["updated"], false);
    assert_eq!(
        std::fs::read(&exe).unwrap(),
        std::fs::read(env!("CARGO_BIN_EXE_kh")).unwrap()
    );
}

#[test]
fn update_replaces_the_binary() {
    let (_, routes) = release("9.9.9", None);
    let base = serve(routes);
    let (d, exe) = copy_kh();
    let o = kh(&exe, &base, &["update", "--yes"]);
    assert!(o.status.success(), "{o:?}");
    assert_eq!(json(&o)["updated"], true);
    let out = Command::new(&exe).output().unwrap();
    assert_eq!(String::from_utf8_lossy(&out.stdout), "fake kh\n");
    assert_eq!(
        std::fs::read_dir(d.path()).unwrap().count(),
        1,
        "temp file left behind"
    );
}

#[test]
fn update_without_yes_off_a_terminal_is_a_usage_error() {
    let (_, routes) = release("9.9.9", None);
    let base = serve(routes);
    let (_d, exe) = copy_kh();
    let o = kh(&exe, &base, &["update"]);
    assert_eq!(o.status.code(), Some(2), "{o:?}");
}

#[test]
fn checksum_mismatch_changes_nothing() {
    let (_, routes) = release("9.9.9", Some(&"0".repeat(64)));
    let base = serve(routes);
    let (_d, exe) = copy_kh();
    let o = kh(&exe, &base, &["update", "--yes"]);
    assert_eq!(o.status.code(), Some(6), "{o:?}");
    assert!(String::from_utf8_lossy(&o.stderr).contains("checksum mismatch"));
    assert_eq!(
        std::fs::read(&exe).unwrap(),
        std::fs::read(env!("CARGO_BIN_EXE_kh")).unwrap()
    );
}

#[test]
fn pinned_version_and_missing_release() {
    let (_, routes) = release("9.9.9", None);
    let base = serve(routes);
    let (_d, exe) = copy_kh();
    let o = kh(&exe, &base, &["update", "--version", "8.0.0", "--yes"]);
    assert_eq!(o.status.code(), Some(5), "{o:?}");
    let o = kh(&exe, &base, &["update", "--version", "nope"]);
    assert_eq!(o.status.code(), Some(2), "{o:?}");
    let o = kh(&exe, &base, &["update", "--version", "9.9.9", "--yes"]);
    assert!(o.status.success(), "{o:?}");
}

#[test]
fn up_to_date_when_the_latest_is_not_newer() {
    let (_, routes) = release("0.0.1", None);
    let base = serve(routes);
    let (_d, exe) = copy_kh();
    let o = kh(&exe, &base, &["update", "--yes"]);
    assert!(o.status.success(), "{o:?}");
    assert_eq!(json(&o)["updated"], false);
}

#[test]
fn doctor_lists_checks() {
    let (_d, exe) = copy_kh();
    let o = kh(&exe, "http://127.0.0.1:9", &["doctor"]);
    let rows: Vec<serde_json::Value> = String::from_utf8_lossy(&o.stdout)
        .lines()
        .map(|l| serde_json::from_str(l).unwrap())
        .collect();
    let names: Vec<&str> = rows.iter().filter_map(|r| r["check"].as_str()).collect();
    assert_eq!(names, ["kh", "git", "gh", "token", "repository", "magic"]);
    let gh = rows.iter().find(|r| r["check"] == "gh").unwrap();
    assert_eq!(gh["ok"], false);
    // git is on the test PATH, so no required check fails
    assert!(o.status.success(), "{o:?}");
}
