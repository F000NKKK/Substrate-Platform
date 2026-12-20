//! Fake tools and the runner every test of the suite drives.

use std::fs;
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use substrate_installer_app::control::CancelToken;
use substrate_installer_app::ports::tools::{ToolCommand, ToolControl, ToolError, ToolRunner};
use substrate_installer_domain::platforms::{Arch, Os, PlatformTag};
use substrate_installer_domain::sources::Toolchain;
use substrate_installer_process::{CargoBin, ProcessToolRunner};

pub(crate) const LINUX: PlatformTag = PlatformTag::new(Os::Linux, Arch::X86_64);

pub(crate) fn script(dir: &Path, name: &str, body: &str) {
    let path = dir.join(name);
    fs::write(&path, format!("#!/bin/sh\n{body}\n")).expect("script is written");
    fs::set_permissions(&path, fs::Permissions::from_mode(0o755)).expect("script is executable");
}

/// A fake tool that prints its name and arguments on stdout, and an error line on stderr.
pub(crate) fn echoing(dir: &Path, name: &str) {
    script(dir, name, "echo \"$0 $*\" | sed 's|.*/||'\necho oops >&2");
}

pub(crate) fn toolchain() -> Toolchain {
    Toolchain::new("1.99").expect("a toolchain")
}

/// Runs `command`, collecting the output lines.
pub(crate) fn run(
    runner: &ProcessToolRunner,
    command: &ToolCommand,
    cancel: &CancelToken,
) -> (Result<PathBuf, ToolError>, Vec<String>) {
    let lines = Mutex::new(Vec::new());
    let output = |line: &str| lines.lock().expect("lock").push(line.to_owned());
    let result = run_with_output(runner, command, cancel, &output);
    (result, lines.into_inner().expect("lock"))
}

/// Runs a fake executable with the provided output observer.
pub(crate) fn run_with_output(
    runner: &ProcessToolRunner,
    command: &ToolCommand,
    cancel: &CancelToken,
    output: &dyn Fn(&str),
) -> Result<PathBuf, ToolError> {
    runner.run(command, &ToolControl { cancel, output })
}

pub(crate) fn runner(dir: &Path) -> ProcessToolRunner {
    ProcessToolRunner::new(CargoBin::new(dir), LINUX)
}
