//! What the client tells a server it can do.

use serde_json::{Value, json};

/// What every Substrate editor can show: the common language features, as
/// plain text or Markdown.
pub(crate) fn client(semantic_tokens: Option<Value>, client_commands: &[String]) -> Value {
    let markup = json!(["markdown", "plaintext"]);
    let mut capabilities = json!({
        "general": { "positionEncodings": ["utf-16"] },
        "window": { "workDoneProgress": true },
        "workspace": workspace(),
        "textDocument": {
            "synchronization": { "didSave": true, "dynamicRegistration": false },
            "completion": {
                "completionList": { "itemDefaults": ["editRange", "data"] },
                "completionItem": {
                    "snippetSupport": true,
                    "documentationFormat": markup,
                    "labelDetailsSupport": true,
                    "tagSupport": { "valueSet": [1] },
                    "resolveSupport": { "properties": ["documentation", "detail"] },
                },
            },
            "hover": { "contentFormat": markup },
            "signatureHelp": {
                "contextSupport": true,
                "signatureInformation": {
                    "documentationFormat": markup,
                    "parameterInformation": { "labelOffsetSupport": true },
                    "activeParameterSupport": true,
                },
            },
            "definition": { "linkSupport": true },
            "typeDefinition": { "linkSupport": true },
            "implementation": { "linkSupport": true },
            "callHierarchy": { "dynamicRegistration": false },
            "typeHierarchy": { "dynamicRegistration": false },
            "references": {},
            "documentHighlight": {},
            "codeLens": { "dynamicRegistration": false },
            "inlayHint": { "dynamicRegistration": false },
            "documentSymbol": { "hierarchicalDocumentSymbolSupport": true },
            "foldingRange": { "dynamicRegistration": false, "lineFoldingOnly": false },
            "formatting": {},
            "rename": { "prepareSupport": true },
            "codeAction": { "dynamicRegistration": false, "codeActionLiteralSupport": { "codeActionKind": { "valueSet": ["", "quickfix", "refactor", "refactor.extract", "refactor.inline", "refactor.rewrite", "source", "source.organizeImports", "source.fixAll"] } }, "isPreferredSupport": true, "disabledSupport": true, "dataSupport": true, "resolveSupport": { "properties": ["edit"] } },
            "publishDiagnostics": { "relatedInformation": true, "dataSupport": true },
        },
    });
    // The renderer declares its capabilities. The server independently
    // returns its actual semanticTokensProvider.legend during initialize.
    if let Some(semantic_tokens) = semantic_tokens {
        capabilities["textDocument"]["semanticTokens"] = semantic_tokens;
        capabilities["workspace"]["semanticTokens"] = json!({ "refreshSupport": true });
    }
    if !client_commands.is_empty() {
        capabilities["experimental"]["commands"]["commands"] = json!(client_commands);
    }
    capabilities
}

fn workspace() -> Value {
    json!({
        "configuration": true,
        "workspaceFolders": true,
        "workspaceEdit": { "documentChanges": true },
        "fileOperations": { "dynamicRegistration": false, "willRename": true, "didRename": true },
        "symbol": {},
        "codeLens": { "refreshSupport": true },
        "inlayHint": { "refreshSupport": true },
    })
}
