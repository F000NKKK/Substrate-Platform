//! Unexpected transport termination versus an intentional shutdown.

use std::io::{BufReader, Cursor, Read, Write};
use std::sync::mpsc;
use std::time::Duration;

use serde_json::{Value, json};
use substrate_framing::{read_frame, write_frame};
use substrate_lsp_domain::Notification;

use crate::Client;

const STOPPED: &str = "substrate/serverStopped";
const WAIT: Duration = Duration::from_secs(5);

fn connection(
    input: impl Read + Send + 'static,
    output: impl Write + Send + 'static,
) -> (Client, mpsc::Receiver<Notification>) {
    let (tx, rx) = mpsc::channel();
    let client = Client::connect("test", input, output, move |n| {
        tx.send(n).ok();
    });
    (client, rx)
}

#[test]
fn malformed_protocol_reports_why_it_stopped() {
    let (client, notes) = connection(Cursor::new(b"not a header\r\n\r\n"), std::io::sink());
    let note = notes.recv_timeout(WAIT).unwrap();
    assert_eq!(note.method, STOPPED);
    assert!(
        note.params["reason"]
            .as_str()
            .unwrap()
            .contains("not a header")
    );
    assert!(client.is_stopped());
    assert!(client.notify("other", Value::Null).is_err());
    assert!(notes.try_recv().is_err());
}

#[test]
fn broken_write_and_eof_notify_only_once() {
    struct BrokenWriter;
    impl Write for BrokenWriter {
        fn write(&mut self, _: &[u8]) -> std::io::Result<usize> {
            Err(std::io::ErrorKind::BrokenPipe.into())
        }
        fn flush(&mut self) -> std::io::Result<()> {
            Ok(())
        }
    }
    let (input, writer) = std::io::pipe().unwrap();
    let (client, notes) = connection(input, BrokenWriter);
    assert!(client.notify("other", Value::Null).is_err());
    let note = notes.recv_timeout(WAIT).unwrap();
    assert_eq!(note.method, STOPPED);
    assert!(note.params["reason"].as_str().unwrap().contains("write"));
    drop(writer);
    assert!(notes.recv_timeout(Duration::from_millis(100)).is_err());
    assert!(client.is_stopped());
}

#[test]
fn normal_shutdown_never_emits_a_stopped_notification() {
    let (input, mut from_server) = std::io::pipe().unwrap();
    let (to_server, output) = std::io::pipe().unwrap();
    let (client, notes) = connection(input, output);
    let mut requests = BufReader::new(to_server);
    let shutting = std::thread::spawn(move || client.shutdown());
    let shutdown = read_frame(&mut requests).unwrap().unwrap();
    assert_eq!(shutdown["method"], "shutdown");
    write_frame(
        &mut from_server,
        &json!({"jsonrpc":"2.0","id":shutdown["id"],"result":null}),
    )
    .unwrap();
    assert_eq!(
        read_frame(&mut requests).unwrap().unwrap()["method"],
        "exit"
    );
    drop(from_server);
    shutting.join().unwrap();
    assert!(notes.recv_timeout(Duration::from_millis(100)).is_err());
}

#[cfg(unix)]
#[test]
fn process_exit_reports_status_and_retains_stderr_output() {
    use substrate_lsp_domain::ServerDefinition;
    use substrate_run_app::LogSink;
    use substrate_run_process::SystemLauncher;
    let mut definition = ServerDefinition::new("/bin/sh");
    definition.args = vec!["-c".into(), "echo deliberate-stderr >&2; exit 17".into()];
    let log = LogSink::new();
    let (tx, rx) = mpsc::channel();
    let client = Client::start(
        &SystemLauncher,
        &definition,
        &std::env::temp_dir(),
        log.clone(),
        move |note| {
            tx.send(note).ok();
        },
    )
    .unwrap();
    let note = rx.recv_timeout(WAIT).unwrap();
    assert_eq!(note.method, STOPPED);
    assert!(note.params["reason"].as_str().unwrap().contains("17"));
    client.shutdown();
    // stderr's reader is independent of the protocol EOF.
    let deadline = std::time::Instant::now() + WAIT;
    while !log
        .lines()
        .iter()
        .any(|line| line.text == "deliberate-stderr")
    {
        assert!(std::time::Instant::now() < deadline);
        std::thread::sleep(Duration::from_millis(10));
    }
    assert!(
        log.lines()
            .iter()
            .any(|line| line.text.contains("Language server stopped"))
    );
}
