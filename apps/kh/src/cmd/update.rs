//! `kh update`: replace the running `kh` with the newest `kh-v<version>` GitHub release, checked
//! against its `.sha256` (magic's `magic update`, minus the daily hint). The repository also
//! tags `cli-v*` and `desktop-v*` releases, so `releases/latest` may not be kh's: the release
//! list is read and the highest `kh-v` tag wins. `KH_API_URL` (the release list) and
//! `KH_DOWNLOAD_BASE` (`<base>/kh-v<version>/<asset>`) point it at a fake server in tests.

use std::io::{Read, Write};
use std::path::Path;
use std::time::Duration;

use palette_kaihuman::error::KhError;
use sha2::{Digest, Sha256};

use crate::ctx::Ctx;

pub const REPO: &str = "kaihuman-hq/kaihuman";
pub const TAG_PREFIX: &str = "kh-v";
const MAX_DOWNLOAD: u64 = 200 * 1024 * 1024;

#[derive(Debug, clap::Args)]
pub struct Args {
    /// Only report whether a newer release exists
    #[arg(long)]
    check: bool,
    /// Install this release (e.g. 0.2.0), even if it is older
    #[arg(long, value_name = "VERSION")]
    version: Option<String>,
}

/// A release version; a prerelease sorts before its release.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct Version(u64, u64, u64, bool);

pub fn parse_version(s: &str) -> Option<Version> {
    let s = s
        .trim()
        .trim_start_matches(TAG_PREFIX)
        .trim_start_matches('v');
    let (core, release) = match s.split_once(['-', '+']) {
        Some((c, _)) => (c, false),
        None => (s, true),
    };
    let mut it = core.split('.');
    let mut n = || it.next()?.parse::<u64>().ok();
    let v = Version(n()?, n()?, n()?, release);
    it.next().is_none().then_some(v)
}

/// Must match the targets of .github/workflows/kh-release.yml and kh-install.sh.
pub fn target() -> Result<&'static str, KhError> {
    Ok(match (std::env::consts::OS, std::env::consts::ARCH) {
        ("linux", "x86_64") => "x86_64-unknown-linux-musl",
        ("linux", "aarch64") => "aarch64-unknown-linux-musl",
        ("macos", "x86_64") => "x86_64-apple-darwin",
        ("macos", "aarch64") => "aarch64-apple-darwin",
        (os, arch) => {
            return Err(KhError::Other(format!(
                "no prebuilt kh for {os}/{arch}; build it from source: cargo install --git https://github.com/{REPO} kh"
            )));
        }
    })
}

/// `kh-<version>-<target>.tar.gz`, holding `kh-<version>-<target>/kh`.
pub fn asset_name(version: &str, target: &str) -> String {
    format!("kh-{version}-{target}.tar.gz")
}

/// The highest non-draft, non-prerelease `kh-v` version in a GitHub release list.
pub fn latest_from_json(json: &str) -> Option<String> {
    let v: serde_json::Value = serde_json::from_str(json).ok()?;
    v.as_array()?
        .iter()
        .filter(|r| r["draft"] != true && r["prerelease"] != true)
        .filter_map(|r| r["tag_name"].as_str()?.strip_prefix(TAG_PREFIX))
        .filter_map(|t| Some((parse_version(t)?, t)))
        .filter(|(v, _)| v.3)
        .max()
        .map(|(_, t)| t.to_string())
}

/// `<hex>  <name>` or a bare hash.
pub fn parse_sha(text: &str) -> Option<String> {
    let h = text.split_whitespace().next()?.to_ascii_lowercase();
    (h.len() == 64 && h.bytes().all(|b| b.is_ascii_hexdigit())).then_some(h)
}

pub fn sha256_hex(data: &[u8]) -> String {
    Sha256::digest(data)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}

/// The `kh` file of a release `.tar.gz`.
pub fn extract_binary(targz: &[u8]) -> Result<Vec<u8>, KhError> {
    let bad = |e: std::io::Error| KhError::Invalid(format!("release archive: {e}"));
    let mut ar = tar::Archive::new(flate2::read::GzDecoder::new(targz));
    for entry in ar.entries().map_err(bad)? {
        let mut e = entry.map_err(bad)?;
        let p = e.path().map_err(bad)?.into_owned();
        if p.file_name().is_some_and(|f| f == "kh") && e.header().entry_type().is_file() {
            let mut buf = Vec::new();
            e.read_to_end(&mut buf).map_err(bad)?;
            return Ok(buf);
        }
    }
    Err(KhError::Invalid(
        "release archive has no `kh` binary".into(),
    ))
}

fn perm_hint(dir: &Path) -> KhError {
    KhError::Other(format!(
        "cannot write to {}: run `sudo kh update`, or reinstall into a directory you own: curl -fsSL https://kaihuman.com/kh-install.sh | sh",
        dir.display()
    ))
}

/// Write `bytes` beside `exe`, then rename over it (atomic on one filesystem; a running `kh`
/// keeps its old inode).
pub fn replace_binary(exe: &Path, bytes: &[u8]) -> Result<(), KhError> {
    let dir = exe
        .parent()
        .ok_or_else(|| KhError::Other("kh has no directory".into()))?;
    let tmp = dir.join(format!(".kh.new.{}", std::process::id()));
    let write = || -> std::io::Result<()> {
        let mut f = std::fs::File::create(&tmp)?;
        f.write_all(bytes)?;
        f.sync_all()?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(&tmp, std::fs::Permissions::from_mode(0o755))?;
        }
        std::fs::rename(&tmp, exe)
    };
    write().map_err(|e| {
        let _ = std::fs::remove_file(&tmp);
        if e.kind() == std::io::ErrorKind::PermissionDenied {
            perm_hint(dir)
        } else {
            KhError::Other(format!("replace {}: {e}", exe.display()))
        }
    })
}

fn agent(secs: u64) -> ureq::Agent {
    ureq::Agent::config_builder()
        .timeout_global(Some(Duration::from_secs(secs)))
        .user_agent(concat!("kh/", env!("CARGO_PKG_VERSION")))
        .build()
        .into()
}

fn get(agent: &ureq::Agent, url: &str, limit: u64, what: &str) -> Result<Vec<u8>, KhError> {
    match agent.get(url).call() {
        Ok(mut r) => r
            .body_mut()
            .with_config()
            .limit(limit)
            .read_to_vec()
            .map_err(|e| KhError::Net(format!("{what}: {e}"))),
        Err(ureq::Error::StatusCode(404)) => Err(KhError::NotFound(format!(
            "{what}: not found (does that release exist?)"
        ))),
        Err(ureq::Error::StatusCode(c @ (403 | 429))) => Err(KhError::Net(format!(
            "{what}: GitHub answered {c} (rate limit?). Try later, or skip the lookup: kh update --version <x.y.z>"
        ))),
        Err(ureq::Error::StatusCode(c)) => Err(KhError::Other(format!("{what}: HTTP {c}"))),
        Err(e) => Err(KhError::Net(format!(
            "{what}: cannot reach the server: {e}"
        ))),
    }
}

/// The newest `kh` release version, from `KH_API_URL` or GitHub.
pub fn latest(cx: &Ctx, agent: &ureq::Agent) -> Result<String, KhError> {
    let url = cx
        .var("KH_API_URL")
        .unwrap_or_else(|| format!("https://api.github.com/repos/{REPO}/releases?per_page=100"));
    let body = get(agent, &url, 4 * 1024 * 1024, "checking for updates")?;
    latest_from_json(&String::from_utf8_lossy(&body))
        .ok_or_else(|| KhError::NotFound("checking for updates: no kh-v release found".into()))
}

pub fn run(cx: &Ctx, a: Args) -> Result<(), KhError> {
    let current = env!("CARGO_PKG_VERSION");
    let ag = agent(120);
    let (version, pinned) = match &a.version {
        Some(v) => {
            parse_version(v)
                .ok_or_else(|| KhError::Usage(format!("'{v}' is not a version like 0.2.0")))?;
            (
                v.trim_start_matches(TAG_PREFIX)
                    .trim_start_matches('v')
                    .to_string(),
                true,
            )
        }
        None => (latest(cx, &ag)?, false),
    };
    let (cur, new) = (parse_version(current), parse_version(&version));
    let newer = new > cur;
    let mut report = serde_json::json!({
        "current": current,
        "latest": version,
        "update_available": newer,
    });
    if a.check || (!pinned && !newer) || (pinned && cur == new) {
        report["updated"] = false.into();
        cx.out.object(&report);
        return Ok(());
    }

    let exe = std::env::current_exe()
        .and_then(|p| p.canonicalize())
        .map_err(|e| KhError::Other(format!("locate the running kh: {e}")))?;
    let dir = exe
        .parent()
        .ok_or_else(|| KhError::Other("kh has no directory".into()))?;
    // Fail before downloading when the directory is read-only for us.
    let probe = dir.join(format!(".kh.probe.{}", std::process::id()));
    match std::fs::File::create(&probe) {
        Ok(_) => {
            let _ = std::fs::remove_file(&probe);
        }
        Err(e) if e.kind() == std::io::ErrorKind::PermissionDenied => return Err(perm_hint(dir)),
        Err(e) => return Err(KhError::Other(format!("check {}: {e}", dir.display()))),
    }
    let word = if new < cur { "Downgrade" } else { "Update" };
    cx.confirm(&format!("{word} kh {current} -> {version}"))?;
    if cx.g.dry_run {
        report["updated"] = false.into();
        report["dry_run"] = true.into();
        cx.out.object(&report);
        return Ok(());
    }

    let asset = asset_name(&version, target()?);
    let base = cx
        .var("KH_DOWNLOAD_BASE")
        .unwrap_or_else(|| format!("https://github.com/{REPO}/releases/download"));
    let base = format!("{}/{TAG_PREFIX}{version}", base.trim_end_matches('/'));
    cx.out.note(&format!("downloading {asset} ..."));
    let archive = get(
        &ag,
        &format!("{base}/{asset}"),
        MAX_DOWNLOAD,
        &format!("downloading {asset}"),
    )?;
    let sums = get(
        &ag,
        &format!("{base}/{asset}.sha256"),
        64 * 1024,
        "downloading the checksum",
    )?;
    let want = parse_sha(&String::from_utf8_lossy(&sums))
        .ok_or_else(|| KhError::Invalid(format!("{asset}.sha256 is malformed")))?;
    let got = sha256_hex(&archive);
    if got != want {
        return Err(KhError::Invalid(format!(
            "checksum mismatch for {asset} (expected {want}, got {got}); nothing was changed"
        )));
    }
    replace_binary(&exe, &extract_binary(&archive)?)?;
    report["updated"] = true.into();
    report["path"] = exe.display().to_string().into();
    cx.out.object(&report);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn versions() {
        assert!(parse_version("kh-v0.2.0") > parse_version("0.1.9"));
        assert!(parse_version("1.0.0") > parse_version("1.0.0-rc1"));
        assert_eq!(parse_version("1.2"), None);
        assert_eq!(parse_version("1.2.3.4"), None);
    }

    #[test]
    fn latest_skips_other_apps_drafts_and_prereleases() {
        let json = r#"[
            {"tag_name":"cli-v9.0.0"},
            {"tag_name":"kh-v0.3.0","draft":true},
            {"tag_name":"kh-v0.4.0-rc1"},
            {"tag_name":"kh-v0.5.0","prerelease":true},
            {"tag_name":"kh-v0.2.10"},
            {"tag_name":"kh-v0.2.9"}
        ]"#;
        assert_eq!(latest_from_json(json).as_deref(), Some("0.2.10"));
        assert_eq!(latest_from_json(r#"{"message":"rate limit"}"#), None);
        assert_eq!(latest_from_json("[]"), None);
    }

    #[test]
    fn names_and_sums() {
        assert_eq!(
            asset_name("0.1.0", "x86_64-unknown-linux-musl"),
            "kh-0.1.0-x86_64-unknown-linux-musl.tar.gz"
        );
        let h = "A".repeat(64);
        assert_eq!(
            parse_sha(&format!("{h}  f.tar.gz\n")),
            Some(h.to_lowercase())
        );
        assert_eq!(parse_sha("short"), None);
        assert_eq!(
            sha256_hex(b""),
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
        );
    }

    #[cfg(unix)]
    #[test]
    fn replace_leaves_no_temp_file() {
        use std::os::unix::fs::PermissionsExt;
        let d = tempfile::tempdir().unwrap();
        let exe = d.path().join("kh");
        std::fs::write(&exe, b"old").unwrap();
        replace_binary(&exe, b"new").unwrap();
        assert_eq!(std::fs::read(&exe).unwrap(), b"new");
        assert_ne!(
            std::fs::metadata(&exe).unwrap().permissions().mode() & 0o111,
            0
        );
        assert_eq!(std::fs::read_dir(d.path()).unwrap().count(), 1);
    }
}
