//! Captures one trusted preparation process without unbounded pipe reads.

use std::io::{self, Read};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

use substrate_run_app::ports::{ChildProcess, Launched, ProcessLauncher};
use substrate_run_domain::Task;

const MAX_OUTPUT: u64 = 256 * 1024;
const POLL: Duration = Duration::from_millis(10);

pub(super) fn capture(
    launcher: &dyn ProcessLauncher,
    task: &Task,
    timeout: Duration,
) -> io::Result<Vec<u8>> {
    let mut process = launcher.launch(task)?;
    let result = collect(&mut process, timeout);
    if result.is_err() && !matches!(process.child.try_wait(), Ok(Some(_))) {
        process.child.kill_tree();
        reap(process.child.as_mut());
    }
    result
}

fn read_pipe(stream: Option<Box<dyn Read + Send>>) -> JoinHandle<io::Result<Vec<u8>>> {
    thread::spawn(move || {
        let mut bytes = Vec::new();
        stream
            .ok_or_else(|| io::Error::other("missing process pipe"))?
            .take(MAX_OUTPUT + 1)
            .read_to_end(&mut bytes)?;
        if bytes.len() as u64 > MAX_OUTPUT {
            return Err(io::Error::other(
                "workspace preparation output limit exceeded",
            ));
        }
        Ok(bytes)
    })
}

fn collect(process: &mut Launched, timeout: Duration) -> io::Result<Vec<u8>> {
    let stdout = read_pipe(process.stdout.take());
    let stderr = read_pipe(process.stderr.take());
    let start = Instant::now();
    loop {
        if let Some(exit) = process.child.try_wait()?
            && stdout.is_finished()
            && stderr.is_finished()
        {
            let output = join(stdout)?;
            let errors = join(stderr)?;
            return if exit.success {
                Ok(output)
            } else {
                let detail = String::from_utf8_lossy(&errors);
                Err(io::Error::other(format!(
                    "workspace preparation failed ({}): {}",
                    exit.description,
                    detail.chars().take(2048).collect::<String>()
                )))
            };
        }
        if start.elapsed() >= timeout {
            return Err(io::Error::new(
                io::ErrorKind::TimedOut,
                "workspace preparation timed out",
            ));
        }
        thread::sleep(POLL.min(timeout.saturating_sub(start.elapsed())));
    }
}

fn join(reader: JoinHandle<io::Result<Vec<u8>>>) -> io::Result<Vec<u8>> {
    reader
        .join()
        .map_err(|_| io::Error::other("workspace preparation reader panicked"))?
}

fn reap(child: &mut dyn ChildProcess) {
    let start = Instant::now();
    while matches!(child.try_wait(), Ok(None)) && start.elapsed() < Duration::from_millis(100) {
        thread::sleep(POLL);
    }
}
