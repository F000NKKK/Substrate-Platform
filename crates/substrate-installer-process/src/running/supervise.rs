//! Running a program, watched.

use std::io;
use std::path::Path;
use std::process::{Child, Command, Stdio};
use std::time::Duration;

use substrate_installer_app::ports::tools::ToolControl;
use substrate_run_process::kill_tree;

use super::ended::Ended;
use super::output::Output;
use super::process_group::{resume, stop};

/// Runs `program arguments` with the system's own environment in a process
/// group of its own, telling every line it prints, stopping its group while
/// the token is paused and killing the tree once it is cancelled.
pub(super) fn supervise(
    program: &Path,
    arguments: &[String],
    control: &ToolControl<'_>,
) -> io::Result<Ended> {
    let Some(mut child) = start(control, || spawn(program, arguments))? else {
        return Ok(Ended::Cancelled);
    };
    let output = Output::start(&mut child);
    let ended = watch(&mut child, &output, control);
    if ended.is_err() {
        kill_tree(&mut child);
        child.wait().ok();
    }
    output.finish(control.output);
    ended
}

/// A cross-fork writer can briefly keep an otherwise ready executable busy.
/// Retry only starting it, never the download or an already-started process.
fn start<T>(
    control: &ToolControl<'_>,
    mut spawn: impl FnMut() -> io::Result<T>,
) -> io::Result<Option<T>> {
    let mut retries = 9;
    loop {
        if control.cancel.is_cancelled() {
            return Ok(None);
        }
        match spawn() {
            Err(error) if retries > 0 && error.kind() == io::ErrorKind::ExecutableFileBusy => {
                retries -= 1;
                std::thread::sleep(Duration::from_millis(30));
            }
            result => return result.map(Some),
        }
    }
}

fn spawn(program: &Path, arguments: &[String]) -> io::Result<Child> {
    let mut command = substrate_process::command(program);
    command
        .args(arguments)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    own_group(&mut command);
    command.spawn()
}

/// The child leads a process group of its own (pgid = its pid).
fn own_group(command: &mut Command) {
    #[cfg(unix)]
    std::os::unix::process::CommandExt::process_group(command, 0);
    #[cfg(not(unix))]
    let _ = command;
}

/// Relays output and obeys the token until the child ends.
fn watch(child: &mut Child, output: &Output, control: &ToolControl<'_>) -> io::Result<Ended> {
    let mut stopped = false;
    loop {
        output.relay(control.output);
        if control.cancel.is_cancelled() {
            kill_tree(child);
            child.wait()?;
            return Ok(Ended::Cancelled);
        }
        let paused = control.cancel.is_paused();
        if paused != stopped {
            stopped = paused;
            if paused {
                stop(child);
            } else {
                resume(child);
            }
        }
        if let Some(status) = child.try_wait()? {
            return Ok(Ended::Exited(status));
        }
    }
}

#[cfg(test)]
mod tests {
    use std::io;

    use substrate_installer_app::control::CancelToken;
    use substrate_installer_app::ports::tools::ToolControl;

    use super::start;

    #[test]
    fn retries_only_busy_executables() -> io::Result<()> {
        let cancel = CancelToken::new();
        let control = ToolControl {
            cancel: &cancel,
            output: &|_| {},
        };
        let mut calls = 0;
        let result = start(&control, || {
            calls += 1;
            if calls == 1 {
                Err(io::Error::from(io::ErrorKind::ExecutableFileBusy))
            } else {
                Ok(42)
            }
        })?;
        assert_eq!(result, Some(42));
        assert_eq!(calls, 2);

        let mut denied_calls = 0;
        let denied: io::Result<Option<()>> = start(&control, || {
            denied_calls += 1;
            Err(io::Error::from(io::ErrorKind::PermissionDenied))
        });
        assert!(denied.is_err_and(|error| error.kind() == io::ErrorKind::PermissionDenied));
        assert_eq!(denied_calls, 1);
        Ok(())
    }

    #[test]
    fn cancellation_stops_busy_retry() -> io::Result<()> {
        let cancel = CancelToken::new();
        let control = ToolControl {
            cancel: &cancel,
            output: &|_| {},
        };
        let mut calls = 0;
        let result: Option<()> = start(&control, || {
            calls += 1;
            cancel.cancel();
            Err(io::Error::from(io::ErrorKind::ExecutableFileBusy))
        })?;
        assert_eq!(result, None);
        assert_eq!(calls, 1);
        Ok(())
    }
}
