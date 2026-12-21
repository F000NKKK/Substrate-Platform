//! A server as the TOML list has it.

use std::collections::BTreeMap;

use serde::Deserialize;
use substrate_lsp_domain::{ClientAction, ClientCommand, ServerDefinition, WorkspacePreparation};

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

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct PreparationDto {
    marker: String,
    command: String,
    #[serde(default)]
    args: Vec<String>,
    result_field: String,
    initialization_array: String,
    timeout_ms: u64,
}

impl From<PreparationDto> for WorkspacePreparation {
    fn from(value: PreparationDto) -> Self {
        Self {
            marker: value.marker,
            command: value.command,
            args: value.args,
            result_field: value.result_field,
            initialization_array: value.initialization_array,
            timeout_ms: value.timeout_ms,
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
    #[serde(default)]
    preparation: Option<PreparationDto>,
}

impl From<ServerDto> for ServerDefinition {
    fn from(server: ServerDto) -> Self {
        Self {
            command: server.command,
            args: server.args,
            env: server.env,
            client_commands: server.client_commands.into_iter().map(Into::into).collect(),
            preparation: server.preparation.map(Into::into),
            initialization_options: server
                .initialization_options
                .and_then(|options| serde_json::to_value(options).ok()),
        }
    }
}
