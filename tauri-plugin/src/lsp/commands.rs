//! Language servers, as commands.
#![expect(
    clippy::unreachable,
    reason = "the expansion of `#[tauri::command]` contains `unreachable!`"
)]
#![expect(
    clippy::needless_pass_by_value,
    reason = "Tauri hands a command its arguments by value: `State` and deserialized parameters cannot be borrowed"
)]

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use serde_json::Value;
use substrate_host_contract::events;
use substrate_lsp_app::{Client, ClientFeatures};
use substrate_lsp_domain::{Languages, LspError, Notification, ServerDefinition};
use substrate_message::Message;
use substrate_run_app::LogSink;
use substrate_run_process::SystemLauncher;
use substrate_workspace_app::Workspace;
use tauri::{AppHandle, Emitter, Runtime, State};

use super::Servers;
use super::language_entry::LanguageEntry;
use super::notification_event::NotificationEvent;
use super::output_event::OutputEvent;
use super::server::{Generation, Server};
use crate::blocking;

/// The product's languages.
#[tauri::command]
pub(crate) fn lsp_languages(languages: State<'_, Languages>) -> Vec<LanguageEntry> {
    languages
        .all()
        .iter()
        .map(|l| LanguageEntry {
            id: l.id.clone(),
            extensions: l.extensions.clone(),
            file_names: l.file_names.clone(),
            has_server: l.server.is_some(),
            client_commands: l.server.as_ref().map_or_else(BTreeMap::new, |server| {
                server
                    .client_commands
                    .iter()
                    .map(|command| (command.name.clone(), command.action.name()))
                    .collect()
            }),
        })
        .collect()
}

/// Starts `language`'s server for the workspace folder `root` (once: a
/// running one is reused) and resolves with its capabilities.
#[tauri::command]
#[expect(
    clippy::too_many_arguments,
    reason = "Tauri command: the parameters are the UI's arguments and injected state"
)]
pub(crate) async fn lsp_start<R: Runtime>(
    app: AppHandle<R>,
    workspace: State<'_, Workspace>,
    languages: State<'_, Languages>,
    servers: State<'_, Servers>,
    root: String,
    language: String,
    semantic_tokens: Option<Value>,
    resource_create: Option<bool>,
) -> Result<Value, Message> {
    workspace.check(Path::new(&root))?;
    let definition = languages
        .find(&language)
        .and_then(|l| l.server.clone())
        .ok_or_else(|| LspError::NoServer {
            language: language.clone(),
        })?;
    let slot = servers.slot(&root, &language)?;
    blocking(move || {
        slot.start(&language, || {
            launch(
                &app,
                &definition,
                &root,
                &language,
                RendererFeatures {
                    semantic_tokens,
                    resource_create: resource_create.unwrap_or(false) && cfg!(feature = "fs"),
                },
            )
        })
    })
    .await
}

/// Sends server stderr lines to the UI.
fn server_log<R: Runtime>(app: &AppHandle<R>, root: &str, language: &str) -> LogSink {
    let log = LogSink::new();
    let (log_app, log_root, log_language) = (app.clone(), root.to_string(), language.to_string());
    log.on_push(move |line| {
        let event = OutputEvent {
            root: log_root.clone(),
            language: log_language.clone(),
            line: line.text.clone(),
        };
        // The UI window is gone: nobody to tell.
        log_app.emit(events::LSP_OUTPUT, event).ok();
    });
    log
}

struct RendererFeatures {
    semantic_tokens: Option<Value>,
    resource_create: bool,
}

/// Starts and initializes `definition`'s server for `root`, its log and its
/// notifications going to the UI.
fn launch<R: Runtime>(
    app: &AppHandle<R>,
    definition: &ServerDefinition,
    root: &str,
    language: &str,
    renderer: RendererFeatures,
) -> Result<Server, LspError> {
    let log = server_log(app, root, language);
    let dir = PathBuf::from(root);
    let initialization_options =
        super::prepare::initialization_options(&SystemLauncher, definition, &dir)?;
    let generation = Generation::default();
    let client = Client::start(
        &SystemLauncher,
        definition,
        &dir,
        log,
        notification_router(app, root, language, generation.clone()),
    )?;
    let commands = definition
        .client_commands
        .iter()
        .map(|command| command.name.clone())
        .collect::<Vec<_>>();
    match client.initialize_with_features(
        &dir,
        initialization_options,
        ClientFeatures {
            semantic_tokens: renderer.semantic_tokens,
            client_commands: &commands,
            resource_create: renderer.resource_create,
        },
    ) {
        Ok(capabilities) => Ok(Server {
            client,
            capabilities: host_capabilities(capabilities, renderer.resource_create),
            generation,
        }),
        Err(error) => {
            client.shutdown();
            Err(error)
        }
    }
}

fn notification_router<R: Runtime>(
    app: &AppHandle<R>,
    root: &str,
    language: &str,
    route: Generation,
) -> impl Fn(Notification) + Send + Sync + 'static {
    let (note_app, note_root, note_language) =
        (app.clone(), root.to_string(), language.to_string());
    move |notification| {
        route.emit(|| {
            let event = NotificationEvent {
                root: note_root.clone(),
                language: note_language.clone(),
                method: notification.method,
                params: notification.params,
            };
            // The UI window is gone: nobody to tell.
            note_app.emit(events::LSP_NOTIFICATION, event).ok();
        });
    }
}

/// Keep renderer resource creation opt-in bound to the actual host, not
/// to an arbitrary LSP provider capability or to a language name.
fn host_capabilities(mut capabilities: Value, resource_create: bool) -> Value {
    if let Some(object) = capabilities.as_object_mut() {
        object.insert(
            "_substrateResourceCreate".into(),
            Value::Bool(resource_create),
        );
    }
    capabilities
}

/// `method` with `params` to the server: its result.
#[tauri::command]
pub(crate) async fn lsp_request(
    servers: State<'_, Servers>,
    root: String,
    language: String,
    method: String,
    params: Value,
) -> Result<Value, Message> {
    let client = servers.client(&root, &language)?;
    blocking(move || client.request(&method, params)).await
}

/// `method` with `params` to the server, no answer expected.
#[tauri::command]
pub(crate) fn lsp_notify(
    servers: State<'_, Servers>,
    root: String,
    language: String,
    method: String,
    params: Value,
) -> Result<(), Message> {
    Ok(servers.client(&root, &language)?.notify(&method, params)?)
}

/// The editor opened `path` (in the workspace) with `text` at `version`.
#[tauri::command]
#[expect(
    clippy::too_many_arguments,
    reason = "Tauri command: the parameters are the UI's arguments and injected state"
)]
pub(crate) fn lsp_did_open(
    workspace: State<'_, Workspace>,
    servers: State<'_, Servers>,
    root: String,
    language: String,
    path: String,
    version: i64,
    text: String,
) -> Result<(), Message> {
    let path = PathBuf::from(path);
    workspace.check(&path)?;
    Ok(servers
        .client(&root, &language)?
        .did_open(&path, &language, version, &text)?)
}

/// The editor changed `path` to `text` at `version`.
#[tauri::command]
#[expect(
    clippy::too_many_arguments,
    reason = "Tauri injects state as separate parameters; the UI sends the rest"
)]
pub(crate) fn lsp_did_change(
    servers: State<'_, Servers>,
    root: String,
    language: String,
    path: String,
    version: i64,
    text: String,
) -> Result<(), Message> {
    Ok(servers
        .client(&root, &language)?
        .did_change(Path::new(&path), version, &text)?)
}

/// The editor saved `path`.
#[tauri::command]
pub(crate) fn lsp_did_save(
    servers: State<'_, Servers>,
    root: String,
    language: String,
    path: String,
) -> Result<(), Message> {
    Ok(servers
        .client(&root, &language)?
        .did_save(Path::new(&path))?)
}

/// The editor closed `path`.
#[tauri::command]
pub(crate) fn lsp_did_close(
    servers: State<'_, Servers>,
    root: String,
    language: String,
    path: String,
) -> Result<(), Message> {
    Ok(servers
        .client(&root, &language)?
        .did_close(Path::new(&path))?)
}

/// Stops `language`'s server for `root`, if it runs.
#[tauri::command]
pub(crate) async fn lsp_stop(
    servers: State<'_, Servers>,
    root: String,
    language: String,
) -> Result<(), Message> {
    if let Some(slot) = servers.existing(&root, &language) {
        blocking(move || {
            slot.stop();
            Ok::<_, Message>(())
        })
        .await?;
    }
    Ok(())
}
