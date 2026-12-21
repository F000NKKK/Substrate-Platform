//! How a language server is started.

use std::collections::BTreeMap;
use std::path::Path;

use serde_json::Value;

use crate::WorkspacePreparation;

/// Editor-owned actions that a product may explicitly map a server command to.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ClientAction {
    /// Display references to a declaration.
    ShowReferences,
}

impl ClientAction {
    /// The stable action identifier passed to the renderer.
    #[must_use]
    pub const fn name(self) -> &'static str {
        match self {
            Self::ShowReferences => "showReferences",
        }
    }
}

/// One explicitly configured command name and its editor-owned action.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ClientCommand {
    /// The command identifier understood by the language server.
    pub name: String,
    /// The supported action performed by the editor.
    pub action: ClientAction,
}

/// How a language server is started.
#[derive(Debug, Clone, PartialEq)]
pub struct ServerDefinition {
    /// The program to start.
    pub command: String,
    /// Its arguments.
    pub args: Vec<String>,
    /// Environment variables to set for it.
    pub env: BTreeMap<String, String>,
    /// What `initialize` passes on to it as `initializationOptions`.
    pub initialization_options: Option<Value>,
    /// Client command names expressly assigned to editor-owned actions.
    pub client_commands: Vec<ClientCommand>,
    /// Optional preparation from the trusted product catalog.
    pub preparation: Option<WorkspacePreparation>,
}

impl ServerDefinition {
    /// A server started by `command` with no arguments, environment or options.
    #[must_use]
    pub fn new(command: impl Into<String>) -> Self {
        Self {
            command: command.into(),
            args: Vec::new(),
            env: BTreeMap::new(),
            initialization_options: None,
            client_commands: Vec::new(),
            preparation: None,
        }
    }

    /// The server's name for the user: its program.
    #[must_use]
    pub fn name(&self) -> &str {
        Path::new(&self.command)
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or(&self.command)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_server_is_named_by_its_program() {
        assert_eq!(
            ServerDefinition::new("/opt/bin/rust-analyzer").name(),
            "rust-analyzer"
        );
        assert_eq!(
            ServerDefinition::new("pyright-langserver").name(),
            "pyright-langserver"
        );
        assert_eq!(
            ServerDefinition::new("C:\\ls\\clangd.exe").command,
            "C:\\ls\\clangd.exe"
        );
    }
}
