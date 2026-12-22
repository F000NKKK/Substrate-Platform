//! Guarded replacement of several existing text files. Stage both the new
//! bytes and rollback copies beside each file before replacing any target.
//! Each replacement is atomic on the filesystem. Across files this is a
//! recoverable operation, not a crash-atomic filesystem transaction.
use std::collections::HashSet;
use std::fs::{self, OpenOptions, Permissions};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};

/// One confirmed replacement, with the exact bytes seen in the preview.
#[derive(Debug)]
pub struct TextReplacement {
    /// Existing file; the caller must have authorized this path.
    pub path: PathBuf,
    /// Original text, including line endings and any UTF-8 BOM.
    pub expected: String,
    /// Proposed whole file after applying protocol text edits.
    pub replacement: String,
}

/// A replacement failed. When rollback also failed, its preserved copies
/// are explicitly identified so no original is silently lost.
#[derive(Debug, thiserror::Error)]
#[error("could not replace {path}: {source}; recovery copies: {recovery:?}")]
pub struct TextBatchError {
    /// Original target associated with the failed operation.
    pub path: PathBuf,
    /// Underlying failure.
    #[source]
    pub source: io::Error,
    /// Backup paths preserved after unsuccessful rollback.
    pub recovery: Vec<PathBuf>,
}

fn error(path: &Path, source: io::Error) -> TextBatchError {
    TextBatchError {
        path: path.to_path_buf(),
        source,
        recovery: Vec::new(),
    }
}

fn conflict(path: &Path) -> TextBatchError {
    error(path, io::Error::other("file changed since preview"))
}

/// Owned, uniquely named sibling. Never overwrites an unrelated temporary
/// file, and removes only what this operation actually created.
struct Temp {
    path: PathBuf,
    retain: bool,
}
impl Drop for Temp {
    fn drop(&mut self) {
        if !self.retain {
            drop(fs::remove_file(&self.path));
        }
    }
}

fn stage(path: &Path, bytes: &[u8], permissions: Option<Permissions>) -> io::Result<Temp> {
    static SEQUENCE: AtomicU64 = AtomicU64::new(0);
    let parent = path
        .parent()
        .ok_or_else(|| io::Error::other("no parent directory"))?;
    loop {
        let n = SEQUENCE.fetch_add(1, Ordering::Relaxed);
        let candidate = parent.join(format!(".substrate-text-edit-{}-{n}", std::process::id()));
        let mut options = OpenOptions::new();
        options.write(true).create_new(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt as _;
            options.mode(0o600);
        }
        match options.open(&candidate) {
            Ok(mut file) => {
                let staged = Temp {
                    path: candidate,
                    retain: false,
                };
                let result = (|| {
                    file.write_all(bytes)?;
                    if let Some(permissions) = permissions {
                        file.set_permissions(permissions)?;
                    }
                    file.sync_all()
                })();
                drop(file);
                result?;
                return Ok(staged);
            }
            Err(e) if e.kind() == io::ErrorKind::AlreadyExists => {}
            Err(e) => return Err(e),
        }
    }
}

struct Pending {
    item: TextReplacement,
    original: Temp,
    updated: Temp,
}

fn regular(path: &Path) -> io::Result<fs::Metadata> {
    let metadata = fs::symlink_metadata(path)?;
    if !metadata.file_type().is_file() {
        return Err(io::Error::other("not a regular file"));
    }
    Ok(metadata)
}

fn prepare(replacements: Vec<TextReplacement>) -> Result<Vec<Pending>, TextBatchError> {
    let mut seen = HashSet::new();
    let mut staged = Vec::new();
    for mut item in replacements {
        let requested_path = &item.path;
        // Don't replace a symlink with an ordinary file, and deduplicate
        // alternative spellings of a target before staging anything.
        regular(requested_path).map_err(|e| error(requested_path, e))?;
        let canonical = fs::canonicalize(requested_path).map_err(|e| error(requested_path, e))?;
        if !seen.insert(canonical.clone()) {
            return Err(error(requested_path, io::Error::other("duplicate target")));
        }
        item.path = canonical;
        let path = &item.path;
        let metadata = regular(path).map_err(|e| error(path, e))?;
        if metadata.permissions().readonly() {
            return Err(error(
                path,
                io::Error::new(io::ErrorKind::PermissionDenied, "read-only file"),
            ));
        }
        if fs::read(path).map_err(|e| error(path, e))? != item.expected.as_bytes() {
            return Err(conflict(path));
        }
        if item.expected == item.replacement {
            continue;
        }
        let original = stage(path, item.expected.as_bytes(), Some(metadata.permissions()))
            .map_err(|e| error(path, e))?;
        let updated = stage(
            path,
            item.replacement.as_bytes(),
            Some(metadata.permissions()),
        )
        .map_err(|e| error(path, e))?;
        staged.push(Pending {
            item,
            original,
            updated,
        });
    }
    Ok(staged)
}

fn unchanged(item: &TextReplacement) -> Result<(), TextBatchError> {
    regular(&item.path).map_err(|e| error(&item.path, e))?;
    if fs::read(&item.path).map_err(|e| error(&item.path, e))? == item.expected.as_bytes() {
        Ok(())
    } else {
        Err(conflict(&item.path))
    }
}

fn restore(pending: &mut Pending) -> bool {
    let path = &pending.item.path;
    // Do not clobber a concurrent user's fresh write during rollback. Keep
    // the original sibling as an explicit recovery copy instead.
    if regular(path).is_ok()
        && fs::read(path).is_ok_and(|bytes| bytes == pending.item.replacement.as_bytes())
        && fs::rename(&pending.original.path, path).is_ok()
    {
        pending.original.retain = true; // consumed by rename
        return true;
    }
    pending.original.retain = true;
    false
}

fn commit(
    mut staged: Vec<Pending>,
    mut before_replace: impl FnMut(usize, &Path) -> io::Result<()>,
) -> Result<(), TextBatchError> {
    // All snapshots must still hold immediately before the first write.
    for pending in &staged {
        unchanged(&pending.item)?;
    }
    for i in 0..staged.len() {
        let pending = &staged[i];
        let path = &pending.item.path;
        let result = before_replace(i, path)
            .map_err(|e| error(path, e))
            .and_then(|()| unchanged(&pending.item))
            .and_then(|()| fs::rename(&pending.updated.path, path).map_err(|e| error(path, e)));
        if let Err(mut failure) = result {
            for earlier in staged[..i].iter_mut().rev() {
                if !restore(earlier) {
                    failure.recovery.push(earlier.original.path.clone());
                }
            }
            return Err(failure);
        }
        staged[i].updated.retain = true; // consumed by rename
    }
    Ok(())
}

/// Replace existing regular files only after all preview snapshots match.
/// On an ordinary I/O or stale-file failure after a partial commit, revert
/// earlier files when they still contain the bytes written here. This API
/// deliberately leaves authorization and project/file selection one layer up.
///
/// # Errors
/// Invalid input, stale file contents, or filesystem I/O failure. Preserved
/// recovery copies are included when rollback itself cannot safely finish.
pub fn replace_text_batch(replacements: Vec<TextReplacement>) -> Result<(), TextBatchError> {
    commit(prepare(replacements)?, |_, _| Ok(()))
}

/// Stage an entire file, then install it without replacing any existing
/// entry. A failed stage or exclusive move leaves the destination untouched.
///
/// # Errors
/// Invalid path, failed staging, or a destination that already exists.
pub fn create_text_new(path: &Path, contents: &str) -> Result<(), TextBatchError> {
    let mut staged = stage(path, contents.as_bytes(), None).map_err(|e| error(path, e))?;
    super::rename_entry::exclusive(&staged.path, path).map_err(|e| error(path, e))?;
    staged.retain = true;
    Ok(())
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::AtomicUsize;

    use super::*;

    struct Directory(PathBuf);
    impl Directory {
        fn new() -> Self {
            static NEXT: AtomicUsize = AtomicUsize::new(0);
            let dir = std::env::temp_dir().join(format!(
                "substrate-batch-{}-{}",
                std::process::id(),
                NEXT.fetch_add(1, Ordering::Relaxed)
            ));
            fs::create_dir(&dir).unwrap();
            Self(dir)
        }
        fn fixtures(&self) -> Vec<TextReplacement> {
            (0..30)
                .map(|i| {
                    let path = self.0.join(format!("file-{i}.rs"));
                    let count = if i < 20 { 7 } else { 6 };
                    let expected = "count()\r\n".repeat(count);
                    fs::write(&path, &expected).unwrap();
                    TextReplacement {
                        path,
                        replacement: expected.replace("count", "amount"),
                        expected,
                    }
                })
                .collect()
        }
        fn file_count(&self) -> usize {
            fs::read_dir(&self.0).unwrap().count()
        }
    }
    impl Drop for Directory {
        fn drop(&mut self) {
            drop(fs::remove_dir_all(&self.0));
        }
    }

    #[test]
    fn exclusive_text_creation_preserves_occupied_path_and_removes_staging() {
        let dir = Directory::new();
        let path = dir.0.join("module.rs");
        create_text_new(&path, "pub fn f() {}\r\n").unwrap();
        assert_eq!(fs::read_to_string(&path).unwrap(), "pub fn f() {}\r\n");
        assert!(create_text_new(&path, "foreign").is_err());
        assert_eq!(fs::read_to_string(&path).unwrap(), "pub fn f() {}\r\n");
        assert_eq!(dir.file_count(), 1);
    }

    #[test]
    fn concurrent_creation_has_exactly_one_winner() {
        let dir = Directory::new();
        let path = dir.0.join("module.rs");
        let (first, second) = std::thread::scope(|scope| {
            let first = scope.spawn(|| create_text_new(&path, "first"));
            let second = scope.spawn(|| create_text_new(&path, "second"));
            (first.join().unwrap(), second.join().unwrap())
        });
        assert_ne!(first.is_ok(), second.is_ok());
        assert_eq!(
            fs::read_to_string(&path).unwrap(),
            if first.is_ok() { "first" } else { "second" }
        );
        assert_eq!(dir.file_count(), 1);
    }

    #[cfg(unix)]
    #[test]
    fn exclusive_creation_does_not_replace_a_symlink() {
        let dir = Directory::new();
        let path = dir.0.join("link.rs");
        let target = dir.0.join("target.rs");
        fs::write(&target, "original").unwrap();
        std::os::unix::fs::symlink(&target, &path).unwrap();
        assert!(create_text_new(&path, "wrong").is_err());
        assert!(
            fs::symlink_metadata(&path)
                .unwrap()
                .file_type()
                .is_symlink()
        );
        assert_eq!(fs::read_to_string(target).unwrap(), "original");
        assert_eq!(dir.file_count(), 2);
    }

    #[test]
    fn all_thirty_files_and_two_hundred_references_are_replaced_without_losing_crlf() {
        let dir = Directory::new();
        let items = dir.fixtures();
        let expected: Vec<_> = items
            .iter()
            .map(|item| (item.path.clone(), item.replacement.clone()))
            .collect();
        replace_text_batch(items).unwrap();
        assert_eq!(dir.file_count(), 30);
        assert!(
            expected
                .iter()
                .all(|(path, text)| fs::read_to_string(path).unwrap() == *text)
        );
        assert_eq!(
            expected
                .iter()
                .map(|(_, text)| text.matches("amount()").count())
                .sum::<usize>(),
            200
        );
    }

    #[test]
    fn stale_last_document_changes_no_preceding_file() {
        let dir = Directory::new();
        let items = dir.fixtures();
        fs::write(&items[29].path, "user edit").unwrap();
        assert!(replace_text_batch(items).is_err());
        assert_eq!(dir.file_count(), 30);
        assert_eq!(
            fs::read_to_string(dir.0.join("file-0.rs")).unwrap(),
            "count()\r\n".repeat(7)
        );
        assert_eq!(
            fs::read_to_string(dir.0.join("file-29.rs")).unwrap(),
            "user edit"
        );
    }

    #[test]
    fn failure_during_commit_reverts_earlier_targets_and_preserves_user_change() {
        let dir = Directory::new();
        let items = dir.fixtures();
        let staged = prepare(items).unwrap();
        let result = commit(staged, |i, path| {
            if i == 29 {
                fs::write(path, "changed during commit")?;
            }
            Ok(())
        });
        assert_eq!(result.unwrap_err().recovery, Vec::<PathBuf>::new());
        assert_eq!(dir.file_count(), 30);
        assert_eq!(
            fs::read_to_string(dir.0.join("file-0.rs")).unwrap(),
            "count()\r\n".repeat(7)
        );
        assert_eq!(
            fs::read_to_string(dir.0.join("file-29.rs")).unwrap(),
            "changed during commit"
        );
    }

    #[test]
    fn duplicate_paths_are_rejected_before_commit() {
        let dir = Directory::new();
        let mut items = dir.fixtures();
        items.push(TextReplacement {
            path: items[0].path.clone(),
            expected: items[0].expected.clone(),
            replacement: "duplicate".into(),
        });
        assert!(replace_text_batch(items).is_err());
        assert_eq!(dir.file_count(), 30);
        assert_eq!(
            fs::read_to_string(dir.0.join("file-0.rs")).unwrap(),
            "count()\r\n".repeat(7)
        );
    }

    #[cfg(unix)]
    #[test]
    fn symlink_target_is_rejected_without_overwriting_its_destination() {
        let dir = Directory::new();
        let mut items = dir.fixtures();
        let link = dir.0.join("link.rs");
        std::os::unix::fs::symlink(&items[29].path, &link).unwrap();
        items.push(TextReplacement {
            path: link.clone(),
            expected: items[29].expected.clone(),
            replacement: "wrong".into(),
        });
        assert!(replace_text_batch(items).is_err());
        assert!(fs::symlink_metadata(link).unwrap().file_type().is_symlink());
        assert_eq!(dir.file_count(), 31);
        assert_eq!(
            fs::read_to_string(dir.0.join("file-0.rs")).unwrap(),
            "count()\r\n".repeat(7)
        );
    }

    #[test]
    fn read_only_target_is_rejected_without_writing_any_other_file() {
        let dir = Directory::new();
        let items = dir.fixtures();
        let last = items[29].path.clone();
        let original = fs::metadata(&last).unwrap().permissions();
        let mut readonly = original.clone();
        readonly.set_readonly(true);
        fs::set_permissions(&last, readonly).unwrap();
        let error = replace_text_batch(items).unwrap_err();
        fs::set_permissions(&last, original).unwrap();
        assert_eq!(error.source.kind(), io::ErrorKind::PermissionDenied);
        assert_eq!(dir.file_count(), 30);
        assert_eq!(
            fs::read_to_string(dir.0.join("file-0.rs")).unwrap(),
            "count()\r\n".repeat(7)
        );
    }

    #[test]
    fn rollback_refuses_to_clobber_a_concurrent_user_write_and_keeps_recovery() {
        let dir = Directory::new();
        let items = dir.fixtures();
        let first = items[0].path.clone();
        let staged = prepare(items).unwrap();
        let result = commit(staged, |i, _| {
            if i == 2 {
                fs::write(&first, "user edit")?;
                return Err(io::Error::other("injected replacement failure"));
            }
            Ok(())
        })
        .unwrap_err();
        assert_eq!(fs::read_to_string(&first).unwrap(), "user edit");
        assert_eq!(result.recovery.len(), 1);
        assert_eq!(
            fs::read_to_string(&result.recovery[0]).unwrap(),
            "count()\r\n".repeat(7)
        );
        assert_eq!(
            fs::read_to_string(dir.0.join("file-1.rs")).unwrap(),
            "count()\r\n".repeat(7)
        );
        assert_eq!(dir.file_count(), 31);
    }
}
