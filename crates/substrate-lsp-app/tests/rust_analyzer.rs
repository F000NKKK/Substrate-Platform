//! A real language server end to end: `cargo test -p substrate-lsp-app -- --ignored`
//! with rust-analyzer installed (`rustup component add rust-analyzer`).

use std::time::Duration;

use serde_json::{Value, json};
use substrate_lsp_app::{Client, ClientFeatures};
use substrate_lsp_domain::{LspError, ServerDefinition, uri};
use substrate_run_app::LogSink;
use substrate_run_process::SystemLauncher;

#[test]
#[ignore = "needs rust-analyzer"]
fn rust_analyzer_serves_docs_definition_and_completion() {
    let dir = std::env::temp_dir().join(format!("substrate-lsp-{}", std::process::id()));
    std::fs::create_dir_all(dir.join("src")).unwrap();
    std::fs::write(
        dir.join("Cargo.toml"),
        "[package]\nname = \"probe\"\nversion = \"0.1.0\"\nedition = \"2024\"\n",
    )
    .expect("server supplies completion documentation and replacement range");
    let main = dir.join("src/main.rs");
    let text = probe_source();
    std::fs::write(&main, text).unwrap();

    let server = ServerDefinition::new("rust-analyzer");
    let client = Client::start(&SystemLauncher, &server, &dir, LogSink::new(), |_| {}).unwrap();
    let capabilities = client
        .initialize(
            &dir,
            Some(json!({
                "checkOnSave": false,
                "cargo": { "buildScripts": { "enable": false } },
                "procMacro": { "enable": false }
            })),
            Some(json!({
                "requests": {"full": true},
                "tokenTypes": ["function", "type", "variable", "parameter"],
                "tokenModifiers": ["declaration", "definition", "readonly", "deprecated"],
                "formats": ["relative"]
            })),
            &[],
        )
        .unwrap();
    assert!(capabilities.get("hoverProvider").is_some());
    client.did_open(&main, "rust", 1, text).unwrap();
    let at = |line: u32, character: u32| {
        json!({
            "textDocument": { "uri": uri::from_path(&main) },
            "position": { "line": line, "character": character },
        })
    };
    verify_navigation(&client, &at(2, 13), &uri::from_path(&main));
    verify_call_hierarchy(&client, &at(1, 4), &at(2, 3));
    verify_type_and_implementations(&client, &at(12, 21), &at(7, 7), &uri::from_path(&main));

    verify_semantic_tokens(&client, &capabilities, &uri::from_path(&main));
    verify_deprecation(&client, &capabilities, &uri::from_path(&main), &at(6, 21));
    verify_completion(&client, &main, text, &at(2, 15));
    verify_signature(&client, &main, text);
    verify_inlay_hints(&client, &main, text);
    verify_callable_snippet(&client, &main, text);
    client.shutdown();
    std::fs::remove_dir_all(&dir).ok();
}

fn probe_source() -> &'static str {
    concat!(
        "/// The answer.\nfn answer() -> u32 { 42 }\nfn main() { answer(); }\n",
        "fn scale(value: i32, factor: i32) -> i32 { value * factor }\n",
        "#[deprecated]\nfn legacy_api() {}\nfn legacy_use() { legacy_api(); }\n",
        "trait Readable { fn read(&self); }\nstruct First;\nstruct Second;\n",
        "impl Readable for First { fn read(&self) {} }\n",
        "impl Readable for Second { fn read(&self) {} }\n",
        "fn use_type() { let reader = First; reader.read(); }\n",
    )
}

fn verify_inlay_hints(client: &Client, main: &std::path::Path, text: &str) {
    let source = text.replace(
        "fn main() { answer(); }",
        "fn main() { let inferred = 41_u32; let _ = inferred; }",
    );
    client
        .did_change(main, 4, &source)
        .expect("send inferred variable");
    let params = json!({
        "textDocument": { "uri": uri::from_path(main) },
        "range": { "start": {"line": 0, "character": 0}, "end": {"line": 3, "character": 0} },
    });
    eventually(client, "textDocument/inlayHint", &params, |result| {
        result
            .as_array()
            .is_some_and(|hints| hints.iter().any(is_inferred_hint))
    })
    .expect("rust-analyzer returns an inferred type inlay hint");
    verify_editor_assists(client, main, text);
}

fn verify_editor_assists(client: &Client, main: &std::path::Path, text: &str) {
    let source = text.replace(
        "fn main() { answer(); }",
        "fn main() {\n    let inferred = 41_u32;\n    let _ = inferred;\n}",
    );
    client
        .did_change(main, 5, &source)
        .expect("send multiline Rust source");
    let uri = uri::from_path(main);
    eventually(
        client,
        "textDocument/foldingRange",
        &json!({"textDocument":{"uri":uri}}),
        |result| {
            result.as_array().is_some_and(|ranges| {
                ranges.iter().any(|range| {
                    range["startLine"] == 2
                        && range["endLine"]
                            .as_u64()
                            .is_some_and(|line| (4..=5).contains(&line))
                })
            })
        },
    )
    .expect("rust-analyzer folds the actual multiline function");
    verify_explicit_type_action(client, &uri);
    verify_formatting(client, main);
}

fn verify_formatting(client: &Client, main: &std::path::Path) {
    let source = "fn main(){println!(\"ready\");}\n";
    client
        .did_change(main, 6, source)
        .expect("send unformatted Rust source");
    let params = json!({
        "textDocument": {"uri": uri::from_path(main)},
        "options": {"tabSize": 4, "insertSpaces": true}
    });
    let edits = eventually(client, "textDocument/formatting", &params, |result| {
        result.as_array().is_some_and(|items| !items.is_empty())
    })
    .expect("rust-analyzer and rustfmt return document formatting edits");
    assert_eq!(
        apply_formatting(source, &edits),
        "fn main() {\n    println!(\"ready\");\n}\n"
    );
}

fn apply_formatting(source: &str, edits: &Value) -> String {
    let offset = |position: &Value| {
        let line =
            usize::try_from(position["line"].as_u64().expect("line")).expect("short ASCII fixture");
        let character = usize::try_from(position["character"].as_u64().expect("column"))
            .expect("short ASCII fixture");
        source
            .split_inclusive('\n')
            .take(line)
            .map(str::len)
            .sum::<usize>()
            + character
    };
    let mut changes: Vec<_> = edits
        .as_array()
        .expect("formatting changes")
        .iter()
        .map(|edit| {
            let from = offset(&edit["range"]["start"]);
            let to = offset(&edit["range"]["end"]);
            (from, to, edit["newText"].as_str().expect("replacement"))
        })
        .collect();
    changes.sort_unstable_by_key(|change| std::cmp::Reverse(change.0));
    let mut result = source.to_string();
    for (from, to, new_text) in changes {
        result.replace_range(from..to, new_text);
    }
    result
}

fn verify_explicit_type_action(client: &Client, uri: &str) {
    let params = json!({
        "textDocument":{"uri":uri},
        "range":{"start":{"line":3,"character":8},"end":{"line":3,"character":16}},
        "context":{"diagnostics":[],"triggerKind":1}
    });
    let annotates = |action: &Value| {
        action["title"].as_str().is_some_and(|title| {
            let title = title.to_ascii_lowercase();
            title.contains("explicit type") || title.contains("type annotation")
        })
    };
    let actions = eventually(client, "textDocument/codeAction", &params, |result| {
        result
            .as_array()
            .is_some_and(|items| items.iter().any(annotates))
    })
    .expect("rust-analyzer offers a real explicit type refactoring");
    let action = actions
        .as_array()
        .and_then(|items| items.iter().find(|action| annotates(action)))
        .expect("explicit type action admitted by the predicate");
    let resolved = if action["edit"].is_null() {
        client
            .request("codeAction/resolve", action.clone())
            .expect("resolve the explicit type action")
    } else {
        action.clone()
    };
    let edit = resolved["edit"].to_string();
    assert!(edit.contains(uri) && edit.contains("u32"), "{resolved}");
    assert!(resolved["command"].is_null(), "{resolved}");
}

fn is_inferred_hint(hint: &Value) -> bool {
    if hint["position"]["line"] != 2 || hint["kind"] != 1 {
        return false;
    }
    let label = &hint["label"];
    if let Some(text) = label.as_str() {
        return text.contains("u32");
    }
    label.as_array().is_some_and(|parts| {
        parts
            .iter()
            .filter_map(|part| part["value"].as_str())
            .any(|value| value.contains("u32"))
    })
}

fn verify_callable_snippet(client: &Client, main: &std::path::Path, text: &str) {
    let source = text.replace("answer();", "scal");
    client
        .did_change(main, 7, &source)
        .expect("send an incomplete function name");
    let params = json!({
        "textDocument": { "uri": uri::from_path(main) },
        "position": { "line": 2, "character": 16 },
    });
    eventually(client, "textDocument/completion", &params, |result| {
        completion_items(result).is_some_and(|items| {
            items.iter().any(|item| {
                (item["filterText"] == "scale"
                    || item["label"] == "scale"
                    || item["label"]
                        .as_str()
                        .is_some_and(|label| label.starts_with("scale(")))
                    && item["insertTextFormat"] == 2
                    && item["textEdit"]["newText"].as_str().is_some_and(|snippet| {
                        snippet.starts_with("scale(") && snippet.contains('$')
                    })
            })
        })
    })
    .expect("rust-analyzer returns a function completion with argument tab stops");
}

fn verify_signature(client: &Client, main: &std::path::Path, text: &str) {
    let prefix = "fn main() { let _ = scale(12, ";
    let code = text.replace("fn main() { answer(); }", &format!("{prefix}); }}"));
    client
        .did_change(main, 3, &code)
        .expect("send call with an incomplete second argument");
    let column = u32::try_from(prefix.len()).expect("short ASCII fixture");
    let params = json!({
        "textDocument": { "uri": uri::from_path(main) },
        "position": { "line": 2, "character": column },
    });
    eventually(client, "textDocument/signatureHelp", &params, |result| {
        let sig = &result["signatures"][0];
        let parameter = &sig["parameters"][1]["label"];
        (result["activeParameter"] == 1 || sig["activeParameter"] == 1)
            && parameter.as_array().is_some_and(|range| range.len() == 2)
            && sig["label"]
                .as_str()
                .is_some_and(|label| label.contains("factor: i32"))
    })
    .expect("rust-analyzer returns active signature and UTF-16 parameter offsets");
}

fn verify_semantic_tokens(client: &Client, capabilities: &Value, uri: &str) {
    let token_types = capabilities["semanticTokensProvider"]["legend"]["tokenTypes"]
        .as_array()
        .expect("rust-analyzer's semantic token legend");
    let function = token_types
        .iter()
        .position(|kind| kind == "function")
        .expect("server includes the function semantic token") as u64;
    eventually(
        client,
        "textDocument/semanticTokens/full",
        &json!({ "textDocument": { "uri": uri } }),
        |result| {
            result["data"].as_array().is_some_and(|tokens| {
                tokens
                    .as_chunks::<5>()
                    .0
                    .iter()
                    .any(|token| token[2] == 6 && token[3] == function)
            })
        },
    )
    .expect("rust-analyzer should classify the answer function");
}

fn verify_deprecation(client: &Client, capabilities: &Value, uri: &str, at: &Value) {
    let legend = &capabilities["semanticTokensProvider"]["legend"];
    let bit = legend["tokenModifiers"]
        .as_array()
        .and_then(|items| items.iter().position(|item| item == "deprecated"))
        .expect("server reports deprecated modifier");
    eventually(
        client,
        "textDocument/semanticTokens/full",
        &json!({ "textDocument": { "uri": uri } }),
        |result| {
            result["data"].as_array().is_some_and(|tokens| {
                tokens.as_chunks::<5>().0.iter().any(|token| {
                    token[2] == 10 && token[4].as_u64().is_some_and(|mask| mask & (1 << bit) != 0)
                })
            })
        },
    )
    .expect("rust-analyzer marks the deprecated API");
    eventually(client, "textDocument/completion", at, |result| {
        completion_items(result).is_some_and(|items| {
            items.iter().any(|item| {
                item["label"] == "legacy_api"
                    && item["tags"]
                        .as_array()
                        .is_some_and(|tags| tags.contains(&json!(1)))
            })
        })
    })
    .expect("rust-analyzer declares the deprecated completion tag");
}

fn verify_completion(client: &Client, main: &std::path::Path, text: &str, params: &Value) {
    let incomplete = text.replace("answer();", "ans");
    client
        .did_change(main, 2, &incomplete)
        .expect("send updated Rust source");
    let is_answer = |item: &Value| {
        (item["filterText"] == "answer" || item["label"] == "answer" || item["label"] == "answer()")
            && item["textEdit"]["range"]["start"]["character"] == 12
    };
    let result = eventually(client, "textDocument/completion", params, |result| {
        completion_items(result).is_some_and(|items| items.iter().any(is_answer))
    })
    .expect("server supplies completion and replacement range");
    let item = completion_items(&result)
        .and_then(|items| items.iter().find(|item| is_answer(item)))
        .expect("answer completion admitted by the predicate");
    let details = if item["documentation"].is_null() {
        client
            .request("completionItem/resolve", item.clone())
            .expect("resolve completion documentation")
    } else {
        item.clone()
    };
    assert_eq!(details["documentation"]["value"], "The answer.");
}

fn completion_items(result: &Value) -> Option<&Vec<Value>> {
    result.as_array().or_else(|| result["items"].as_array())
}

fn verify_navigation(client: &Client, position: &Value, source: &str) {
    eventually(client, "textDocument/hover", position, |result| {
        result["contents"]["value"]
            .as_str()
            .is_some_and(|text| text.contains("The answer.") && text.contains("fn answer"))
    })
    .expect("rust-analyzer should resolve the fixture");
    eventually(client, "textDocument/definition", position, |result| {
        !result.is_null() && result.to_string().contains(source)
    })
    .expect("rust-analyzer should resolve the fixture");
}

fn verify_call_hierarchy(client: &Client, answer: &Value, main: &Value) {
    verify_call_relation(
        client,
        answer,
        "callHierarchy/incomingCalls",
        "from",
        "main",
    );
    verify_call_relation(client, main, "callHierarchy/outgoingCalls", "to", "answer");
}

fn verify_call_relation(client: &Client, at: &Value, method: &str, field: &str, target: &str) {
    let roots = eventually(client, "textDocument/prepareCallHierarchy", at, |result| {
        result.as_array().is_some_and(|items| !items.is_empty())
    })
    .expect("rust-analyzer prepares an authored call hierarchy");
    let root = roots[0].clone();
    eventually(client, method, &json!({"item": root}), |result| {
        result.as_array().is_some_and(|items| {
            items.iter().any(|item| {
                item[field]["name"] == target
                    && item["fromRanges"].as_array().is_some_and(|ranges| {
                        ranges.iter().any(|range| range["start"]["line"] == 2)
                    })
            })
        })
    })
    .expect("actual source call relation and location");
}

fn verify_type_and_implementations(
    client: &Client,
    variable: &Value,
    trait_name: &Value,
    uri: &str,
) {
    eventually(client, "textDocument/typeDefinition", variable, |result| {
        has_target_line(result, uri, 8)
    })
    .expect("rust-analyzer locates the inferred variable type");
    eventually(
        client,
        "textDocument/implementation",
        trait_name,
        |result| has_target_line(result, uri, 10) && has_target_line(result, uri, 11),
    )
    .expect("rust-analyzer returns both actual implementations");
}

fn has_target_line(result: &Value, uri: &str, line: u32) -> bool {
    if let Some(items) = result.as_array() {
        return items.iter().any(|item| has_target_line(item, uri, line));
    }
    (result["targetUri"] == uri && result["targetSelectionRange"]["start"]["line"] == line)
        || (result["uri"] == uri && result["range"]["start"]["line"] == line)
}

/// Starting the workspace and applying changes can return an empty answer or
/// `ContentModified` before the language server has indexed the current version.
fn eventually(
    client: &Client,
    method: &str,
    params: &Value,
    good: impl Fn(&Value) -> bool,
) -> Result<Value, String> {
    let mut last = Value::Null;
    for _ in 0..60 {
        match client.request(method, params.clone()) {
            Ok(value) if good(&value) => return Ok(value),
            Ok(value) => last = value,
            Err(LspError::Rejected { reason, .. })
                if reason.eq_ignore_ascii_case("content modified") => {}
            Err(other) => return Err(format!("{method}: {other}")),
        }
        std::thread::sleep(Duration::from_millis(250));
    }
    let last = last.to_string();
    let preview: String = last.chars().take(500).collect();
    Err(format!(
        "{method} did not return the expected result: {preview}"
    ))
}

#[test]
#[ignore = "needs rust-analyzer"]
fn rust_analyzer_resolves_advertised_reference_commands() {
    let dir = std::env::temp_dir().join(format!("substrate-lens-{}", std::process::id()));
    std::fs::create_dir_all(dir.join("src")).unwrap();
    std::fs::write(
        dir.join("Cargo.toml"),
        "[package]\nname = \"lens_probe\"\nversion = \"0.1.0\"\nedition = \"2024\"\n",
    )
    .unwrap();
    let main = dir.join("src/lib.rs");
    let text = concat!(
        "pub struct Reader;\n",
        "impl Reader { pub fn read(&self) -> u32 { 42 } }\n",
        "pub fn demo() -> u32 { let r = Reader; r.read() }\n"
    );
    std::fs::write(&main, text).unwrap();
    let server = ServerDefinition::new("rust-analyzer");
    let client = Client::start(&SystemLauncher, &server, &dir, LogSink::new(), |_| {}).unwrap();
    let capabilities = client
        .initialize(
            &dir,
            Some(json!({
                "checkOnSave": false,
                "lens": {
                    "references": { "adt": { "enable": true }, "method": { "enable": true } },
                    "run": { "enable": false }, "debug": { "enable": false }
                }
            })),
            None,
            &["rust-analyzer.showReferences".to_string()],
        )
        .unwrap();
    assert_eq!(capabilities["codeLensProvider"]["resolveProvider"], true);
    client.did_open(&main, "rust", 1, text).unwrap();
    assert_reference_lens(&client, &uri::from_path(&main));
    client.shutdown();
    std::fs::remove_dir_all(&dir).ok();
}

fn assert_reference_lens(client: &Client, uri: &str) {
    eventually(
        client,
        "textDocument/codeLens",
        &json!({ "textDocument": {"uri": uri} }),
        |result| {
            result.as_array().is_some_and(|items| {
                items.iter().any(|lens| {
                    let Ok(resolved) = client.request("codeLens/resolve", lens.clone()) else {
                        return false;
                    };
                    let command = &resolved["command"];
                    command["command"] == "rust-analyzer.showReferences"
                        && command["arguments"][0] == uri
                        && command["arguments"][2].as_array().is_some_and(|locations| {
                            locations
                                .iter()
                                .any(|location| location["range"]["start"]["line"] == 2)
                        })
                })
            })
        },
    )
    .expect("actual rust-analyzer reference lens with a source location");
}

fn assist_attempt(client: &Client, params: &Value, title: &str) -> Result<Value, LspError> {
    let result = client.request("textDocument/codeAction", params.clone())?;
    let Some(action) = result
        .as_array()
        .and_then(|items| items.iter().find(|item| item["title"] == title))
    else {
        return Ok(Value::Null);
    };
    if action["edit"].is_null() && action["disabled"].is_null() {
        client.request("codeAction/resolve", action.clone())
    } else {
        Ok(action.clone())
    }
}

fn resolve_ready_assist(client: &Client, params: &Value, title: &str) -> Result<Value, String> {
    // rust-analyzer may announce an unresolved assist during indexing.
    // Re-discover its current resolve data; never accept an empty edit.
    let mut last = Value::Null;
    for _ in 0..60 {
        match assist_attempt(client, params, title) {
            Ok(resolved) if !resolved["edit"].is_null() && resolved["disabled"].is_null() => {
                if !resolved["command"].is_null() {
                    return Err(format!("Unexpected assist command: {resolved}"));
                }
                return Ok(resolved["edit"].clone());
            }
            Ok(resolved) => last = resolved,
            Err(LspError::Rejected { reason, .. })
                if reason.eq_ignore_ascii_case("content modified") => {}
            Err(other) => return Err(format!("{title}: {other}")),
        }
        std::thread::sleep(Duration::from_millis(250));
    }
    Err(format!("{title} did not return a real edit: {last}"))
}

fn resolve_assist(client: &Client, uri: &str, line: u32, character: u32, title: &str) -> Value {
    let position = json!({"line":line,"character":character});
    let params = json!({"textDocument":{"uri":uri},"range":{"start":position,"end":position},"context":{"diagnostics":[],"triggerKind":1}});
    resolve_ready_assist(client, &params, title).expect("real, resolved assist")
}

fn verify_module_resource_edit(client: &Client, main: &std::path::Path, text: &str) {
    let main_uri = uri::from_path(main);
    let new_uri = uri::from_path(&main.with_file_name("child.rs"));
    let edit = resolve_assist(client, &main_uri, 0, 9, "Extract module to file");
    let changes = edit["documentChanges"]
        .as_array()
        .expect("actual resource edits");
    let create = changes
        .iter()
        .position(|op| op["kind"] == "create" && op["uri"] == new_uri)
        .expect("create operation");
    let add = changes
        .iter()
        .position(|op| op["textDocument"]["uri"] == new_uri)
        .expect("text edit for created file");
    assert!(create < add, "{edit}");
    let new_text = &changes[add]["edits"][0];
    assert!(new_text["insertTextFormat"].is_null() || new_text["insertTextFormat"] == 1);
    assert_eq!(new_text["range"]["start"], json!({"line":0,"character":0}));
    assert_eq!(new_text["range"]["end"], json!({"line":0,"character":0}));
    assert!(
        new_text["newText"]
            .as_str()
            .expect("new file source")
            .contains("pub fn greet()")
    );
    let source = changes
        .iter()
        .find(|op| op["textDocument"]["uri"] == main_uri)
        .expect("source edit");
    assert_eq!(apply_formatting(text, &source["edits"]), "pub mod child;\n");
}

fn verify_generated_trait(client: &Client, main: &std::path::Path) {
    let trait_source = "struct Foo;\nimpl Foo { fn add(&self, x: u32) -> u32 { x + 1 } }\n";
    client
        .did_change(main, 2, trait_source)
        .expect("update source for trait extraction");
    let main_uri = uri::from_path(main);
    let edit = resolve_assist(client, &main_uri, 1, 6, "Generate trait from impl");
    let source = edit["documentChanges"]
        .as_array()
        .expect("trait workspace edits")
        .iter()
        .find(|op| op["textDocument"]["uri"] == main_uri)
        .expect("trait source document edit");
    assert!(
        source["edits"]
            .as_array()
            .expect("trait text edits")
            .iter()
            .all(|change| change["insertTextFormat"].is_null() || change["insertTextFormat"] == 1)
    );
    let output = apply_formatting(trait_source, &source["edits"]);
    assert!(
        output.contains("trait Add")
            && output.contains("impl Add for Foo")
            && !output.contains("${"),
        "{output}"
    );
}

#[test]
#[ignore = "needs rust-analyzer"]
fn rust_analyzer_extracts_module_and_generates_trait_plain_text() {
    let dir = std::env::temp_dir().join(format!("substrate-resource-{}", std::process::id()));
    std::fs::create_dir_all(dir.join("src")).expect("create fixture directory");
    std::fs::write(
        dir.join("Cargo.toml"),
        "[package]\nname = \"resource_probe\"\nversion = \"0.1.0\"\nedition = \"2024\"\n",
    )
    .expect("write fixture manifest");
    let main = dir.join("src/lib.rs");
    let text = "pub mod child { pub fn greet() -> u32 { 42 } }\n";
    std::fs::write(&main, text).expect("write fixture source");
    let server = ServerDefinition::new("rust-analyzer");
    let client = Client::start(&SystemLauncher, &server, &dir, LogSink::new(), |_| {})
        .expect("start rust-analyzer");
    client
        .initialize_with_features(
            &dir,
            Some(json!({"checkOnSave":false})),
            ClientFeatures {
                resource_create: true,
                ..Default::default()
            },
        )
        .expect("initialize with resource support");
    client
        .did_open(&main, "rust", 1, text)
        .expect("open fixture");
    verify_module_resource_edit(&client, &main, text);
    verify_generated_trait(&client, &main);
    client.shutdown();
    std::fs::remove_dir_all(&dir).ok();
}
