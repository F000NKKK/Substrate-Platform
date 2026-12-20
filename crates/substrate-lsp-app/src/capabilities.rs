//! What the client tells a server it can do.

use serde_json::{Value, json};

const SEMANTIC_TOKEN_TYPES: &[&str] = &[
    "class",
    "interface",
    "struct",
    "type",
    "typeParameter",
    "enum",
    "enumMember",
    "function",
    "method",
    "property",
    "parameter",
    "variable",
    "constant",
    "const",
    "lifetime",
];

/// What every Substrate editor can show: the common language features, as
/// plain text or Markdown.
pub(crate) fn client() -> Value {
    let markup = json!(["markdown", "plaintext"]);
    json!({
        "general": { "positionEncodings": ["utf-16"] },
        "window": { "workDoneProgress": true },
        "workspace": {
            "configuration": true,
            "workspaceFolders": true,
            "symbol": {},
        },
        "textDocument": {
            "synchronization": { "didSave": true, "dynamicRegistration": false },
            "completion": {
                "completionItem": {
                    "snippetSupport": false,
                    "documentationFormat": markup,
                    "labelDetailsSupport": true,
                    "resolveSupport": { "properties": ["documentation", "detail"] },
                },
            },
            "hover": { "contentFormat": markup },
            "semanticTokens": {
                "dynamicRegistration": false,
                "requests": { "full": true },
                "tokenTypes": SEMANTIC_TOKEN_TYPES,
                "tokenModifiers": ["declaration", "definition", "readonly", "static", "deprecated"],
                "formats": ["relative"],
                "overlappingTokenSupport": false,
                "multilineTokenSupport": false
            },
            "signatureHelp": {
                "contextSupport": true,
                "signatureInformation": {
                    "documentationFormat": markup,
                    "parameterInformation": { "labelOffsetSupport": true },
                    "activeParameterSupport": true,
                },
            },
            "definition": { "linkSupport": true },
            "references": {},
            "documentHighlight": {},
            "documentSymbol": { "hierarchicalDocumentSymbolSupport": true },
            "formatting": {},
            "rename": { "prepareSupport": true },
            "codeAction": {},
            "publishDiagnostics": { "relatedInformation": true },
        },
    })
}
