//! The integration tests' fake GitHub API as a process, for `scripts/palette-parity.sh`.
//!
//! `fake_github <repo> <token> <seed dir> [canned.json]`: every file under `<seed dir>` becomes a
//! repository file (path relative to the dir); `canned.json` maps a GET path to a JSON body
//! (`/search/issues`, `/user/repos`, …). Prints the base URL, serves until stdin closes, then
//! prints one `METHOD path?query` line per request it saw.

#[path = "../tests/it/fake_github.rs"]
mod fake_github;

use std::io::Read;
use std::path::Path;

fn seed(gh: &fake_github::FakeGithub, root: &Path, dir: &Path) {
    let mut entries: Vec<_> = std::fs::read_dir(dir).unwrap().flatten().collect();
    entries.sort_by_key(|e| e.path());
    for e in entries {
        let p = e.path();
        if p.is_dir() {
            seed(gh, root, &p);
        } else {
            let rel = p
                .strip_prefix(root)
                .unwrap()
                .to_string_lossy()
                .replace('\\', "/");
            gh.put_file(&rel, &std::fs::read_to_string(&p).unwrap());
        }
    }
}

fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    let [repo, token, dir, rest @ ..] = a.as_slice() else {
        eprintln!("usage: fake_github <owner/name> <token> <seed dir> [canned.json]");
        std::process::exit(2);
    };
    let gh = fake_github::FakeGithub::start(repo, token);
    seed(&gh, Path::new(dir), Path::new(dir));
    if let Some(c) = rest.first() {
        let v: serde_json::Value =
            serde_json::from_str(&std::fs::read_to_string(c).unwrap()).unwrap();
        for (path, body) in v.as_object().expect("canned.json: an object") {
            gh.canned(path, 200, &body.to_string());
        }
    }
    println!("{}", gh.api());
    let _ = std::io::stdin().read_to_end(&mut Vec::new());
    for r in gh.requests() {
        println!("{} {}?{}", r.method, r.path, r.query);
    }
}
