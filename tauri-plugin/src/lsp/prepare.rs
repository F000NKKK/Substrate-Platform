//! Catalog-defined workspace initialization, deliberately language neutral.

use std::io;
use std::path::{Path, PathBuf};

use serde_json::Value;
use substrate_lsp_domain::{LspError, ServerDefinition, WorkspacePreparation};
use substrate_run_app::ports::ProcessLauncher;
use substrate_run_domain::Task;

use super::prepare_process::capture;

/// The preparation runs inside the existing per-language startup gate. A
/// workspace without the marker receives the original configuration unchanged.
pub(super) fn initialization_options(
    launcher: &dyn ProcessLauncher,
    definition: &ServerDefinition,
    root: &Path,
) -> Result<Option<Value>, LspError> {
    let Some(step) = &definition.preparation else {
        return Ok(definition.initialization_options.clone());
    };
    prepare(
        launcher,
        step,
        root,
        definition.initialization_options.clone(),
    )
    .map_err(|source| LspError::CantStart {
        server: definition.name().to_owned(),
        source,
    })
}

fn prepare(
    launcher: &dyn ProcessLauncher,
    step: &WorkspacePreparation,
    root: &Path,
    options: Option<Value>,
) -> io::Result<Option<Value>> {
    if !step.is_valid() {
        return Err(io::Error::other(
            "invalid workspace preparation configuration",
        ));
    }
    let root = root.canonicalize()?;
    match root.join(&step.marker).symlink_metadata() {
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(options),
        Err(error) => return Err(error),
        Ok(_) => {}
    }
    contained_file(&root, &root.join(&step.marker))?;
    let program = executable(&step.command, &root)?;
    let task = Task::new(
        program
            .to_str()
            .ok_or_else(|| io::Error::other("non-UTF-8 executable path"))?,
    )
    .args(step.args.clone())
    .cwd(&root);
    let output = capture(
        launcher,
        &task,
        std::time::Duration::from_millis(step.timeout_ms),
    )?;
    let path = result_path(&root, step, &output)?;
    merge_options(options, step, &path).map(Some)
}

fn contained_file(root: &Path, file: &Path) -> io::Result<PathBuf> {
    let canonical = file.canonicalize()?;
    if !canonical.starts_with(root) || !canonical.is_file() {
        return Err(io::Error::other(
            "workspace preparation path is outside the root or not a file",
        ));
    }
    Ok(canonical)
}

fn executable(command: &str, root: &Path) -> io::Result<PathBuf> {
    let requested = Path::new(command);
    let candidates = if requested.is_absolute() {
        vec![requested.to_path_buf()]
    } else {
        let name = if command.ends_with(std::env::consts::EXE_SUFFIX) {
            command.to_owned()
        } else {
            format!("{command}{}", std::env::consts::EXE_SUFFIX)
        };
        std::env::var_os("PATH")
            .as_ref()
            .into_iter()
            .flat_map(|path| std::env::split_paths(path))
            .filter(|directory| directory.is_absolute())
            .map(|directory| directory.join(&name))
            .collect()
    };
    candidates
        .into_iter()
        .find_map(|candidate| {
            let parent = candidate.parent()?.canonicalize().ok()?;
            if candidate.starts_with(root) || parent.starts_with(root) {
                return None;
            }
            let path = candidate.canonicalize().ok()?;
            (!path.starts_with(root) && path.is_file() && native_executable(&path)).then_some(path)
        })
        .ok_or_else(|| {
            io::Error::other("workspace preparation executable was not found outside the workspace")
        })
}

#[cfg(unix)]
fn native_executable(path: &Path) -> bool {
    use std::os::unix::fs::PermissionsExt;
    path.metadata()
        .is_ok_and(|info| info.permissions().mode() & 0o111 != 0)
}

#[cfg(windows)]
fn native_executable(path: &Path) -> bool {
    // Do not invoke .bat/.cmd through an implicit command interpreter.
    path.extension()
        .and_then(|part| part.to_str())
        .is_some_and(|part| part.eq_ignore_ascii_case("exe"))
}

#[cfg(not(any(unix, windows)))]
fn native_executable(_: &Path) -> bool {
    true
}

fn result_path(root: &Path, step: &WorkspacePreparation, output: &[u8]) -> io::Result<PathBuf> {
    let json: Value = serde_json::from_slice(output)?;
    let path = json
        .get(&step.result_field)
        .and_then(Value::as_str)
        .map(Path::new)
        .filter(|path| path.is_absolute())
        .ok_or_else(|| io::Error::other("workspace preparation did not return an absolute path"))?;
    contained_file(root, path)
}

fn merge_options(
    options: Option<Value>,
    step: &WorkspacePreparation,
    path: &Path,
) -> io::Result<Value> {
    let mut options = options.unwrap_or_else(|| serde_json::json!({}));
    let object = options
        .as_object_mut()
        .ok_or_else(|| io::Error::other("initialization options are not an object"))?;
    let array = object
        .entry(step.initialization_array.clone())
        .or_insert_with(|| serde_json::json!([]));
    let array = array
        .as_array_mut()
        .ok_or_else(|| io::Error::other("workspace preparation destination is not an array"))?;
    let path = Value::String(
        path.to_str()
            .ok_or_else(|| io::Error::other("non-UTF-8 prepared path"))?
            .to_owned(),
    );
    if !array.contains(&path) {
        array.push(path);
    }
    Ok(options)
}

#[cfg(test)]
#[path = "prepare_tests.rs"]
mod tests;
