//! A running language server.

use std::sync::{Arc, Mutex};

use serde_json::Value;
use substrate_lock::Locked;
use substrate_lsp_app::Client;

/// The generation's notification gate. Only a published, current connection
/// may emit to the UI; startup failures and retired servers never masquerade
/// as the unexpected death of the current session.
#[derive(Clone, Default)]
pub(super) struct Generation(Arc<Mutex<bool>>);

impl Generation {
    pub(super) fn emit(&self, send: impl FnOnce()) {
        let current = self.0.locked();
        if *current {
            send();
        }
    }

    fn activate(&self, client: &Client) -> bool {
        let mut current = self.0.locked();
        if client.is_stopped() {
            return false;
        }
        *current = true;
        true
    }

    fn retire(&self) {
        *self.0.locked() = false;
    }
}

/// A running server and what it said it can do.
pub(super) struct Server {
    /// The connection.
    pub(super) client: Client,
    /// What it said it can do.
    pub(super) capabilities: Value,
    pub(super) generation: Generation,
}

impl Server {
    pub(super) fn activate(&self) -> bool {
        self.generation.activate(&self.client)
    }

    /// Retire the notification route before any intentional shutdown.
    pub(super) fn stop(self) {
        self.generation.retire();
        self.client.shutdown();
    }
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::{AtomicUsize, Ordering};

    use super::*;

    #[test]
    fn retired_and_unpublished_generations_do_not_emit() {
        let gate = Generation::default();
        let count = AtomicUsize::new(0);
        let emit = || {
            count.fetch_add(1, Ordering::Relaxed);
        };
        gate.emit(emit);
        let (input, _writer) = std::io::pipe().unwrap();
        let client = Client::connect("fake", input, std::io::sink(), |_| {});
        assert!(gate.activate(&client));
        gate.emit(emit);
        gate.retire();
        gate.emit(emit);
        assert_eq!(count.load(Ordering::Relaxed), 1);
    }
}
