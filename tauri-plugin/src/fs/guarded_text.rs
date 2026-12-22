//! Project-scoped text preview and validated multi-file replacement.
use std::path::{Path, PathBuf};

use substrate_message::Message;
use substrate_workspace_app::Boundary;
use substrate_workspace_domain::WorkspaceError;
use substrate_workspace_fs::{
    FsError, TextReplacement, create_text_new, read_text, replace_text_batch,
};

/// A project-scoped file, resolving symlinks and checking the selected root.
fn project_file(boundary: &Boundary, root: &Path, path: &Path) -> Result<PathBuf, Message> {
    boundary.check(root)?;
    boundary.check(path)?;
    let root = root
        .canonicalize()
        .map_err(|error| FsError::io(root, error))?;
    if !std::fs::symlink_metadata(path)
        .map_err(|error| FsError::io(path, error))?
        .file_type()
        .is_file()
    {
        return Err(FsError::NotAFile {
            path: path.to_path_buf(),
        }
        .into());
    }
    let canonical = path
        .canonicalize()
        .map_err(|error| FsError::io(path, error))?;
    if !root.is_dir() || !canonical.starts_with(&root) {
        return Err(WorkspaceError::Outside {
            path: path.to_path_buf(),
        }
        .into());
    }
    Ok(canonical)
}

/// One reviewed text replacement. The host checks every path before
/// handing the batch to the filesystem adapter.
#[derive(serde::Deserialize)]
pub(crate) struct BatchTextFile {
    path: String,
    expected: String,
    replacement: String,
}

pub(super) fn checked_text_batch(
    boundary: &Boundary,
    root: &Path,
    files: Vec<BatchTextFile>,
) -> Result<(), Message> {
    let replacements = files
        .into_iter()
        .map(|file| {
            let path = project_file(boundary, root, Path::new(&file.path))?;
            Ok::<_, Message>(TextReplacement {
                path,
                expected: file.expected,
                replacement: file.replacement,
            })
        })
        .collect::<Result<Vec<_>, _>>()?;
    Ok(replace_text_batch(replacements)?)
}

pub(super) fn read_workspace_text(
    boundary: &Boundary,
    root: &Path,
    path: &Path,
) -> Result<String, Message> {
    let path = project_file(boundary, root, path)?;
    Ok(read_text(&path)?)
}

/// Create a new text file in an existing directory of the selected project.
pub(super) fn checked_text_create(
    boundary: &Boundary,
    root: &Path,
    path: &Path,
    contents: &str,
) -> Result<(), Message> {
    let outside = || WorkspaceError::Outside {
        path: path.to_path_buf(),
    };
    boundary.check(root)?;
    boundary.check(path)?;
    if path.components().any(|part| {
        matches!(
            part,
            std::path::Component::ParentDir | std::path::Component::CurDir
        )
    }) {
        return Err(outside().into());
    }
    let canonical_root = root
        .canonicalize()
        .map_err(|error| FsError::io(root, error))?;
    let parent = path.parent().ok_or_else(outside)?;
    let name = path.file_name().ok_or_else(outside)?;
    let parent = parent
        .canonicalize()
        .map_err(|error| FsError::io(parent, error))?;
    if !canonical_root.is_dir() || !parent.is_dir() || !parent.starts_with(&canonical_root) {
        return Err(outside().into());
    }
    Ok(create_text_new(&parent.join(name), contents)?)
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;
    use std::sync::atomic::{AtomicUsize, Ordering};

    use substrate_workspace_app::Workspace;
    use substrate_workspace_fs::DiskPaths;

    use super::*;

    struct Directory(PathBuf);
    impl Directory {
        fn new() -> Self {
            static NEXT: AtomicUsize = AtomicUsize::new(0);
            let dir = std::env::temp_dir().join(format!(
                "substrate-guarded-text-{}-{}",
                std::process::id(),
                NEXT.fetch_add(1, Ordering::Relaxed)
            ));
            std::fs::create_dir(&dir).unwrap();
            Self(dir)
        }
        fn path(&self) -> &Path {
            &self.0
        }
    }
    impl Drop for Directory {
        fn drop(&mut self) {
            drop(std::fs::remove_dir_all(&self.0));
        }
    }
    #[test]
    fn new_text_is_project_scoped_and_never_replaces_any_entry() {
        let project = Directory::new();
        let other = Directory::new();
        let workspace = Workspace::new(Arc::new(DiskPaths));
        workspace.open(project.path()).unwrap();
        workspace.allow(other.path()).unwrap();
        let boundary = workspace.boundary();
        let path = project.path().join("child.rs");
        checked_text_create(&boundary, project.path(), &path, "new").unwrap();
        assert!(checked_text_create(&boundary, project.path(), &path, "wrong").is_err());
        assert_eq!(std::fs::read_to_string(path).unwrap(), "new");
        let missing = project.path().join("missing/child.rs");
        let outside = other.path().join("child.rs");
        for invalid in [&missing, &outside] {
            assert!(checked_text_create(&boundary, project.path(), invalid, "wrong").is_err());
            assert!(!invalid.exists());
        }
    }

    #[cfg(unix)]
    #[test]
    fn new_text_cannot_escape_through_a_linked_parent() {
        let project = Directory::new();
        let other = Directory::new();
        let workspace = Workspace::new(Arc::new(DiskPaths));
        workspace.open(project.path()).unwrap();
        workspace.allow(other.path()).unwrap();
        let link = project.path().join("linked");
        std::os::unix::fs::symlink(other.path(), &link).unwrap();
        assert!(
            checked_text_create(
                &workspace.boundary(),
                project.path(),
                &link.join("child.rs"),
                "wrong"
            )
            .is_err()
        );
        assert!(!other.path().join("child.rs").exists());
    }

    #[test]
    fn text_batch_authorizes_all_paths_before_any_mutation() {
        let directory = Directory::new();
        let other = Directory::new();
        let inside = directory.path().join("inside.rs");
        let outside = other.path().join("outside.rs");
        std::fs::write(&inside, "old").unwrap();
        std::fs::write(&outside, "old").unwrap();
        let workspace = Workspace::new(Arc::new(DiskPaths));
        workspace.open(directory.path()).unwrap();
        let files = [&inside, &outside]
            .into_iter()
            .map(|path| BatchTextFile {
                path: path.to_string_lossy().into_owned(),
                expected: "old".into(),
                replacement: "new".into(),
            })
            .collect();
        assert!(checked_text_batch(&workspace.boundary(), directory.path(), files).is_err());
        assert_eq!(std::fs::read_to_string(inside).unwrap(), "old");
        assert_eq!(std::fs::read_to_string(outside).unwrap(), "old");
    }

    #[test]
    fn read_and_write_cannot_escape_the_selected_root_even_when_another_project_is_open() {
        let project = Directory::new();
        let other = Directory::new();
        let file = other.path().join("other.rs");
        std::fs::write(&file, "old").unwrap();
        let workspace = Workspace::new(Arc::new(DiskPaths));
        workspace.open(project.path()).unwrap();
        workspace.allow(other.path()).unwrap();
        let boundary = workspace.boundary();
        assert!(read_workspace_text(&boundary, project.path(), &file).is_err());
        assert!(
            checked_text_batch(
                &boundary,
                project.path(),
                vec![BatchTextFile {
                    path: file.to_string_lossy().into_owned(),
                    expected: "old".into(),
                    replacement: "new".into()
                }]
            )
            .is_err()
        );
        assert_eq!(std::fs::read_to_string(file).unwrap(), "old");
    }
}
