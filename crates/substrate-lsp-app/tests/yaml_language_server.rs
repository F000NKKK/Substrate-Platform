//! Exercise the real YAML server: `cargo test -p substrate-lsp-app --test yaml_language_server -- --ignored`.
use serde_json::{Value, json};
use substrate_lsp_app::Client;
use substrate_lsp_domain::{ServerDefinition, uri};
use substrate_run_app::LogSink;
use substrate_run_process::SystemLauncher;

#[test]
#[ignore = "needs yaml-language-server on PATH"]
fn yaml_server_serves_yaml_schema_docs_and_completion() {
    let dir = std::env::temp_dir().join(format!("substrate-yaml-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let schema = dir.join("schema.json");
    std::fs::write(
        &schema,
        r#"{"type":"object","properties":{"mode":{"type":"string","enum":["strict","normal"],"markdownDescription":"Controls **validation**."}}}"#,
    )
    .unwrap();
    let source = dir.join("settings.yml");
    let comment = format!(
        "# yaml-language-server: $schema={}\n",
        uri::from_path(&schema)
    );
    let text = format!("{comment}mode: strict\n");
    std::fs::write(&source, &text).unwrap();

    let mut definition = ServerDefinition::new("yaml-language-server");
    definition.args.push("--stdio".into());
    let client = Client::start(&SystemLauncher, &definition, &dir, LogSink::new(), |_| {}).unwrap();
    let capabilities = client.initialize(&dir, None, None, &[]).unwrap();
    assert_eq!(capabilities["hoverProvider"], true);
    assert!(capabilities["completionProvider"].is_object());
    client.did_open(&source, "yaml", 1, &text).unwrap();
    let at = |character| {
        json!({
            "textDocument": { "uri": uri::from_path(&source) },
            "position": { "line": 1, "character": character },
        })
    };
    let hover: Value = client.request("textDocument/hover", at(1)).unwrap();
    assert!(
        hover.to_string().contains("Controls **validation**."),
        "{hover}"
    );

    let current = format!("{comment}mode: \n");
    client.did_change(&source, 2, &current).unwrap();
    let result: Value = client.request("textDocument/completion", at(6)).unwrap();
    let suggestions = result["items"].as_array().expect("completion list");
    for expected in ["strict", "normal"] {
        assert!(
            suggestions.iter().any(|item| item["label"] == expected),
            "{result}"
        );
    }
    client.shutdown();
    std::fs::remove_dir_all(&dir).unwrap();
}
