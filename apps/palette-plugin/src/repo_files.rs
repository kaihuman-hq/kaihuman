//! The palette's repository files: the local clone (default; reads never touch the network, a
//! write commits locally and `after_write` pushes it in the background) or GitHub's contents
//! API (`KH_STORE=api`, and while the first clone is still being made). Same shapes as
//! [`Client`]'s file calls, so modes do not care which.

use std::sync::Arc;

use crate::error::KhError;
use crate::gh::client::{Client, Delete, FolderEntry, Put, Read, TreeEntry};
use crate::store::gh::GhStore;
use crate::store::git::GitStore;
use crate::store::{Base, Change, Store, content_sha};

/// Runs after a write landed in the clone (the plugin starts its background push).
pub type AfterWrite = Arc<dyn Fn() + Send + Sync>;

enum Kind {
    Api(Client),
    Git(Arc<GitStore>),
}

pub struct Files {
    repo: String,
    kind: Kind,
    after_write: Option<AfterWrite>,
}

impl Files {
    pub fn api(client: Client) -> Self {
        Files {
            repo: client.repo().to_string(),
            kind: Kind::Api(client),
            after_write: None,
        }
    }

    pub fn git(repo: &str, store: Arc<GitStore>, after_write: Option<AfterWrite>) -> Self {
        Files {
            repo: repo.to_string(),
            kind: Kind::Git(store),
            after_write,
        }
    }

    pub fn repo(&self) -> &str {
        &self.repo
    }

    /// `git` (the clone) or `github` (the API).
    pub fn kind(&self) -> &'static str {
        match self.kind {
            Kind::Api(_) => "github",
            Kind::Git(_) => "git",
        }
    }

    /// The clone, when that is what this reads.
    pub fn git_store(&self) -> Option<Arc<GitStore>> {
        match &self.kind {
            Kind::Git(g) => Some(g.clone()),
            Kind::Api(_) => None,
        }
    }

    /// The store the `ops` write through.
    pub fn store(&self) -> Arc<dyn Store> {
        match &self.kind {
            Kind::Api(c) => Arc::new(GhStore::new(c.clone())),
            Kind::Git(g) => g.clone(),
        }
    }

    /// Call after a write through [`store`](Self::store) succeeded.
    pub fn wrote(&self) {
        if let Some(f) = &self.after_write {
            f();
        }
    }

    fn git_err(e: KhError) -> String {
        e.to_string()
    }

    /// A file; `etag` (from an earlier `Found`) answers `NotModified` when unchanged.
    pub fn read(&self, path: &str, etag: Option<&str>) -> Result<Read, String> {
        let g = match &self.kind {
            Kind::Api(c) => return c.read(path, etag),
            Kind::Git(g) => g,
        };
        let Some(f) = g.read(path).map_err(Self::git_err)? else {
            return Ok(Read::Missing);
        };
        if etag == Some(f.sha.as_str()) {
            return Ok(Read::NotModified);
        }
        Ok(Read::Found {
            content: String::from_utf8_lossy(&f.bytes).into_owned(),
            etag: Some(f.sha.clone()),
            sha: f.sha,
        })
    }

    /// Every file (blobs only from the clone).
    pub fn tree(&self) -> Result<Vec<TreeEntry>, String> {
        let g = match &self.kind {
            Kind::Api(c) => return c.tree(),
            Kind::Git(g) => g,
        };
        Ok(g.tree()
            .map_err(Self::git_err)?
            .into_iter()
            .map(|e| TreeEntry {
                path: e.path,
                kind: "blob".into(),
                sha: Some(e.sha),
            })
            .collect())
    }

    /// Files (`file`) and folders (`dir`) directly in `path`; missing = empty.
    pub fn folder(&self, path: &str) -> Result<Vec<FolderEntry>, String> {
        let g = match &self.kind {
            Kind::Api(c) => return c.folder(path),
            Kind::Git(g) => g,
        };
        let prefix = format!("{}/", path.trim_end_matches('/'));
        let mut out: Vec<FolderEntry> = Vec::new();
        for e in g.tree().map_err(Self::git_err)? {
            let Some(rest) = e.path.strip_prefix(&prefix) else {
                continue;
            };
            let entry = match rest.split_once('/') {
                None => FolderEntry {
                    name: rest.into(),
                    sha: e.sha,
                    kind: "file".into(),
                },
                Some((dir, _)) => FolderEntry {
                    name: dir.into(),
                    sha: String::new(),
                    kind: "dir".into(),
                },
            };
            if !out.iter().any(|o| o.name == entry.name) {
                out.push(entry);
            }
        }
        Ok(out)
    }

    /// Writes `content` over version `sha` (none: create); a stale version = `Rejected`.
    pub fn put(
        &self,
        path: &str,
        content: &str,
        sha: Option<&str>,
        message: &str,
    ) -> Result<Put, String> {
        let g = match &self.kind {
            Kind::Api(c) => return c.put(path, content, sha, message),
            Kind::Git(g) => g,
        };
        let base = sha.map_or(Base::Absent, |s| Base::Sha(s.into()));
        match g.commit(&[Change::put(path, content, base)], message) {
            Ok(_) => {
                self.wrote();
                Ok(Put::Written {
                    sha: content_sha(content.as_bytes()),
                })
            }
            Err(KhError::Conflict(_)) => Ok(Put::Rejected),
            Err(e) => Err(e.to_string()),
        }
    }

    /// Deletes version `sha`.
    pub fn delete(&self, path: &str, sha: &str, message: &str) -> Result<Delete, String> {
        let g = match &self.kind {
            Kind::Api(c) => return c.delete(path, sha, message),
            Kind::Git(g) => g,
        };
        if g.read(path).map_err(Self::git_err)?.is_none() {
            return Ok(Delete::Missing);
        }
        match g.commit(&[Change::delete(path, Base::Sha(sha.into()))], message) {
            Ok(_) => {
                self.wrote();
                Ok(Delete::Deleted)
            }
            Err(KhError::Conflict(_)) => Ok(Delete::Rejected),
            Err(e) => Err(e.to_string()),
        }
    }
}
