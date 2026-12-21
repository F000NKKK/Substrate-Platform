//! Directory browsing/mutation — list one directory level (a host lazily
//! expands a file tree by calling this per-node), create/rename/remove
//! files and folders, and read/write a file's content — as text (for an
//! editor) or raw bytes (for a binary viewer). Plain `std::fs`.

use std::io;
use std::path::Path;

use substrate_workspace_domain::{DirectoryEntry, EntryKind};

/// One directory level, not recursive — a file tree widget calls this again
/// for a folder node the moment it's expanded, rather than loading an entire
/// subtree up front.
///
/// # Errors
///
/// The underlying I/O error.
pub fn list(path: &Path) -> io::Result<Vec<DirectoryEntry>> {
    let mut entries = Vec::new();
    for entry in std::fs::read_dir(path)? {
        let entry = entry?;
        let file_type = entry.file_type()?;
        let kind = if file_type.is_dir() {
            EntryKind::Directory
        } else {
            EntryKind::File
        };
        entries.push(DirectoryEntry {
            name: entry.file_name().to_string_lossy().into_owned(),
            path: entry.path(),
            kind,
        });
    }
    // Folders first, then case-insensitive by name.
    entries.sort_by_cached_key(|e| (e.kind != EntryKind::Directory, e.name.to_lowercase()));
    Ok(entries)
}

/// Creates an empty file, truncating one that exists.
///
/// # Errors
///
/// The underlying I/O error.
pub fn create_file(path: &Path) -> io::Result<()> {
    std::fs::File::create(path).map(|_| ())
}

/// Creates a folder.
///
/// # Errors
///
/// The underlying I/O error.
pub fn create(path: &Path) -> io::Result<()> {
    std::fs::create_dir(path)
}

/// Atomically moves `from` to `to`, never replacing an existing entry.
///
/// # Errors
/// The underlying I/O error, including an occupied destination or a
/// filesystem that cannot guarantee an exclusive rename.
pub fn rename(from: &Path, to: &Path) -> io::Result<()> {
    super::rename_entry::exclusive(from, to)
}

/// Removes a file or a directory (recursively) at `path`.
///
/// # Errors
///
/// The underlying I/O error.
pub fn remove(path: &Path) -> io::Result<()> {
    if path.is_dir() {
        std::fs::remove_dir_all(path)
    } else {
        std::fs::remove_file(path)
    }
}

/// Reads a file's entire content as text — an editor's "open file". Fails
/// with [`io::ErrorKind::InvalidData`] for anything that isn't valid UTF-8
/// (an image, an archive, ...) — use [`read_file_bytes`] for those.
///
/// # Errors
///
/// The underlying I/O error.
pub fn read_file(path: &Path) -> io::Result<String> {
    std::fs::read_to_string(path)
}

/// Reads a file's entire content as raw bytes — for binary files a text
/// editor can't open (an image viewer, a hex view). A host shipping these
/// over IPC should send them as a binary payload (or base64), not as a JSON
/// array of numbers.
///
/// # Errors
///
/// The underlying I/O error.
pub fn read_file_bytes(path: &Path) -> io::Result<Vec<u8>> {
    std::fs::read(path)
}

/// Overwrites a file's entire content — an editor's "save".
///
/// # Errors
///
/// The underlying I/O error.
pub fn write_file(path: &Path, contents: &str) -> io::Result<()> {
    std::fs::write(path, contents)
}

/// Copies a file or a whole folder to `to` (which mustn't exist): Copy and
/// Paste, Add Existing Item.
///
/// # Errors
///
/// The underlying I/O error.
pub fn copy(from: &Path, to: &Path) -> io::Result<()> {
    if from.is_dir() {
        std::fs::create_dir(to)?;
        for entry in std::fs::read_dir(from)? {
            let entry = entry?;
            copy(&entry.path(), &to.join(entry.file_name()))?;
        }
        Ok(())
    } else {
        std::fs::copy(from, to).map(|_| ())
    }
}

/// Binary counterpart to [`write_file`].
///
/// # Errors
///
/// The underlying I/O error.
pub fn write_file_bytes(path: &Path, contents: &[u8]) -> io::Result<()> {
    std::fs::write(path, contents)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(name: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!("substrate-dir-{name}-{}", std::process::id()));
        std::fs::remove_dir_all(&dir).ok();
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn list_dir_puts_dirs_first_then_sorts_case_insensitively() {
        let dir = temp_dir("list");
        for file in ["b.txt", "A.txt", "c.txt"] {
            create_file(&dir.join(file)).unwrap();
        }
        for sub in ["zeta", "Alpha"] {
            create(&dir.join(sub)).unwrap();
        }

        let names: Vec<_> = list(&dir)
            .unwrap()
            .into_iter()
            .map(|e| (e.name, e.kind))
            .collect();
        assert_eq!(
            names,
            vec![
                ("Alpha".to_string(), EntryKind::Directory),
                ("zeta".to_string(), EntryKind::Directory),
                ("A.txt".to_string(), EntryKind::File),
                ("b.txt".to_string(), EntryKind::File),
                ("c.txt".to_string(), EntryKind::File),
            ]
        );
        remove(&dir).unwrap();
    }

    #[test]
    fn binary_files_round_trip_but_fail_as_text() {
        let dir = temp_dir("bytes");
        let path = dir.join("image.png");
        let bytes = [0x89, b'P', b'N', b'G', 0xff, 0x00, 0xfe];
        write_file_bytes(&path, &bytes).unwrap();

        assert_eq!(read_file_bytes(&path).unwrap(), bytes);
        assert_eq!(
            read_file(&path).unwrap_err().kind(),
            io::ErrorKind::InvalidData
        );
        remove(&dir).unwrap();
    }
    #[test]
    fn exclusive_rename_preserves_existing_files_and_directories() {
        let root = temp_dir("rename-exclusive");
        let from = root.join("source");
        let to = root.join("destination");
        write_file(&from, "source contents").unwrap();
        write_file(&to, "destination contents").unwrap();
        assert!(rename(&from, &to).is_err());
        assert_eq!(read_file(&from).unwrap(), "source contents");
        assert_eq!(read_file(&to).unwrap(), "destination contents");
        let renamed = root.join("new");
        rename(&from, &renamed).unwrap();
        assert!(!from.exists());
        assert_eq!(read_file(&renamed).unwrap(), "source contents");
        let old_dir = root.join("old-dir");
        let other_dir = root.join("existing-dir");
        create(&old_dir).unwrap();
        create(&other_dir).unwrap();
        write_file(&old_dir.join("child"), "preserve").unwrap();
        assert!(rename(&old_dir, &other_dir).is_err());
        assert_eq!(read_file(&old_dir.join("child")).unwrap(), "preserve");
        let moved_dir = root.join("new-dir");
        rename(&old_dir, &moved_dir).unwrap();
        assert!(!old_dir.exists());
        assert_eq!(read_file(&moved_dir.join("child")).unwrap(), "preserve");
        remove(&root).unwrap();
    }

    #[test]
    fn concurrent_renames_do_not_replace_the_winner() {
        let root = temp_dir("rename-race");
        let one = root.join("one");
        let two = root.join("two");
        let destination = root.join("destination");
        write_file(&one, "one").unwrap();
        write_file(&two, "two").unwrap();
        let outcomes = std::thread::scope(|scope| {
            let first = scope.spawn(|| rename(&one, &destination));
            let second = scope.spawn(|| rename(&two, &destination));
            (first.join().unwrap(), second.join().unwrap())
        });
        assert_ne!(outcomes.0.is_ok(), outcomes.1.is_ok());
        if outcomes.0.is_ok() {
            assert_eq!(read_file(&destination).unwrap(), "one");
            assert_eq!(read_file(&two).unwrap(), "two");
        } else {
            assert_eq!(read_file(&destination).unwrap(), "two");
            assert_eq!(read_file(&one).unwrap(), "one");
        }
        remove(&root).unwrap();
    }
}
