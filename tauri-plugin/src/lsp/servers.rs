//! The running servers.

use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use serde_json::Value;
use substrate_lock::Locked;
use substrate_lsp_app::Client;
use substrate_lsp_domain::LspError;

use super::server::Server;

type Key = (String, String);

/// The running servers, by (workspace root, language id).
#[derive(Default)]
pub(crate) struct Servers {
    slots: Mutex<HashMap<Key, Arc<ServerSlot>>>,
    closed: AtomicBool,
}

impl Servers {
    /// One launch/stop gate per language and workspace. Do not hold the map
    /// lock across a process launch or shutdown.
    pub(super) fn slot(&self, root: &str, language: &str) -> Result<Arc<ServerSlot>, LspError> {
        let mut slots = self.slots.locked();
        if self.closed.load(Ordering::Acquire) {
            return Err(stopped(language));
        }
        Ok(slots
            .entry((root.to_owned(), language.to_owned()))
            .or_insert_with(|| Arc::new(ServerSlot::default()))
            .clone())
    }

    pub(super) fn existing(&self, root: &str, language: &str) -> Option<Arc<ServerSlot>> {
        self.slots
            .locked()
            .get(&(root.to_owned(), language.to_owned()))
            .cloned()
    }

    /// The client of the server running for `root` and `language`.
    ///
    /// # Errors
    ///
    /// No such server runs.
    pub(super) fn client(&self, root: &str, language: &str) -> Result<Client, LspError> {
        self.existing(root, language)
            .and_then(|slot| {
                slot.running
                    .locked()
                    .as_ref()
                    .map(|server| server.client.clone())
            })
            .ok_or_else(|| stopped(language))
    }

    /// Stops every server — the app is closing.
    pub(crate) fn stop_all(&self) {
        let slots: Vec<_> = {
            let mut slots = self.slots.locked();
            self.closed.store(true, Ordering::Release);
            slots.drain().map(|(_, slot)| slot).collect()
        };
        for slot in slots {
            slot.closed.store(true, Ordering::Release);
            slot.stop();
        }
    }
}

fn stopped(language: &str) -> LspError {
    LspError::Stopped {
        server: language.to_owned(),
    }
}

/// Serialize startup and teardown for just one language in one workspace.
/// Requests read the published client independently of this operation lock.
#[derive(Default)]
pub(super) struct ServerSlot {
    operation: Mutex<()>,
    running: Mutex<Option<Server>>,
    closed: AtomicBool,
}

impl ServerSlot {
    pub(super) fn start(
        &self,
        language: &str,
        launch: impl FnOnce() -> Result<Server, LspError>,
    ) -> Result<Value, LspError> {
        let _operation = self.operation.locked();
        if self.closed.load(Ordering::Acquire) {
            return Err(stopped(language));
        }
        let old = {
            let mut running = self.running.locked();
            if let Some(server) = running.as_ref()
                && !server.client.is_stopped()
            {
                return Ok(server.capabilities.clone());
            }
            running.take()
        };
        if let Some(server) = old {
            server.stop();
        }
        let server = launch()?;
        if self.closed.load(Ordering::Acquire) || !server.activate() {
            server.stop();
            return Err(stopped(language));
        }
        let capabilities = server.capabilities.clone();
        *self.running.locked() = Some(server);
        Ok(capabilities)
    }

    pub(super) fn stop(&self) {
        let _operation = self.operation.locked();
        let server = self.running.locked().take();
        if let Some(server) = server {
            server.stop();
        }
    }
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::AtomicUsize;
    use std::time::Duration;

    use super::*;
    use crate::lsp::server::Generation;

    fn fake_server(input: std::io::PipeReader) -> Server {
        Server {
            client: Client::connect("fake", input, std::io::sink(), |_| {}),
            capabilities: serde_json::json!({"first": true}),
            generation: Generation::default(),
        }
    }

    #[test]
    fn concurrent_starts_reuse_the_first_initialized_server() {
        let slot = Arc::new(ServerSlot::default());
        let launches = Arc::new(AtomicUsize::new(0));
        let (input, _writer) = std::io::pipe().unwrap();
        let first = {
            let slot = slot.clone();
            let launches = launches.clone();
            std::thread::spawn(move || {
                slot.start("test", || {
                    launches.fetch_add(1, Ordering::Relaxed);
                    std::thread::sleep(Duration::from_millis(50));
                    Ok(fake_server(input))
                })
            })
        };
        // Wait until the first launch holds the operation lock.
        while launches.load(Ordering::Relaxed) == 0 {
            std::thread::yield_now();
        }
        let second = slot
            .start("test", || {
                panic!("a second start must reuse the first server");
            })
            .unwrap();
        assert_eq!(first.join().unwrap().unwrap(), second);
        assert_eq!(launches.load(Ordering::Relaxed), 1);
    }
}
