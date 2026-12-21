//! A server as the TOML list has it.

use std::collections::BTreeMap;

use serde::Deserialize;
use substrate_lsp_domain::{ClientAction, ClientCommand, ServerDefinition};

/// Only explicitly supported client actions are accepted by the language list.
#[derive(Deserialize)]
#[serde(rename_all = "snake_case")]
enum ClientActionDto {
    ShowReferences,
}

impl From<ClientActionDto> for ClientAction {
    fn from(action: ClientActionDto) -> Self {
        match action {
            ClientActionDto::ShowReferences => Self::ShowReferences,
        }
    }
}

/// A command descriptor as it appears in the product catalog.
#[derive(Deserialize)]
struct ClientCommandDto {
    name: String,
    action: ClientActionDto,
}

impl From<ClientCommandDto> for ClientCommand {
    fn from(command: ClientCommandDto) -> Self {
        Self {
            name: command.name,
            action: command.action.into(),
        }
    }
}

/// The `server = { … }` table of a language.
#[derive(Deserialize)]
pub(crate) struct ServerDto {
    command: String,
    #[serde(default)]
    args: Vec<String>,
    #[serde(default)]
    env: BTreeMap<String, String>,
    #[serde(default)]
    initialization_options: Option<toml::Table>,
    #[serde(default)]
    client_commands: Vec<ClientCommandDto>,
}

impl From<ServerDto> for ServerDefinition {
    fn from(server: ServerDto) -> Self {
        Self {
            command: server.command,
            args: server.args,
            env: server.env,
            client_commands: server.client_commands.into_iter().map(Into::into).collect(),
            initialization_options: server
                .initialization_options
                .and_then(|options| serde_json::to_value(options).ok()),
        }
    }
}
