//! The `initialize` handshake.

use std::path::Path;

use serde_json::{Value, json};
use substrate_lsp_domain::{LspError, uri};

use crate::{Client, capabilities};

/// Renderer features that can be advertised during initialization.
#[derive(Debug, Default)]
pub struct ClientFeatures<'a> {
    /// Renderer semantic-token legend and supported requests.
    pub semantic_tokens: Option<Value>,
    /// Explicitly supported client commands.
    pub client_commands: &'a [String],
    /// Whether the renderer and host can safely commit file creation.
    pub resource_create: bool,
}

impl Client {
    /// `initialize` for the workspace at `root`, then `initialized`: the
    /// server's capabilities (the result's `capabilities`).
    ///
    /// # Errors
    ///
    /// The server has stopped, does not answer in time, or refuses.
    pub fn initialize(
        &self,
        root: &Path,
        initialization_options: Option<Value>,
        semantic_tokens: Option<Value>,
        client_commands: &[String],
    ) -> Result<Value, LspError> {
        self.initialize_with_features(
            root,
            initialization_options,
            ClientFeatures {
                semantic_tokens,
                client_commands,
                resource_create: false,
            },
        )
    }

    /// Initialize with resource creation support only when the caller can
    /// safely preview and commit standard `CreateFile` operations.
    ///
    /// # Errors
    /// The server has stopped, does not answer in time, or refuses.
    pub fn initialize_with_features(
        &self,
        root: &Path,
        initialization_options: Option<Value>,
        features: ClientFeatures<'_>,
    ) -> Result<Value, LspError> {
        let root_uri = uri::from_path(root);
        let folder_name = root
            .file_name()
            .map_or_else(|| root_uri.clone(), |n| n.to_string_lossy().into_owned());
        let mut params = json!({
            "processId": std::process::id(),
            "clientInfo": { "name": "substrate-platform", "version": env!("CARGO_PKG_VERSION") },
            "rootUri": root_uri,
            "workspaceFolders": [{ "uri": root_uri, "name": folder_name }],
            "capabilities": capabilities::client(features.semantic_tokens, features.client_commands),
        });
        if features.resource_create {
            params["capabilities"]["workspace"]["workspaceEdit"]["resourceOperations"] =
                json!(["create"]);
        }
        if let Some(options) = initialization_options {
            params["initializationOptions"] = options;
        }
        let result = self.request("initialize", params)?;
        self.notify("initialized", json!({}))?;
        Ok(result.get("capabilities").cloned().unwrap_or(Value::Null))
    }
}
