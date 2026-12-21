//! Exercise the real TOML server: `cargo test -p substrate-lsp-app --test taplo -- --ignored`.
use serde_json::{Value, json};
use substrate_lsp_app::Client;
use substrate_lsp_domain::{ServerDefinition, uri};
use substrate_run_app::LogSink;
use substrate_run_process::SystemLauncher;

#[test]
#[ignore = "needs Taplo CLI with LSP on PATH"]
fn taplo_serves_cargo_schema_documentation_and_completions() {
    let dir = std::env::temp_dir().join(format!("substrate-taplo-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    // Pin the fixture's schema locally instead of relying on a catalog request.
    std::fs::write(
        dir.join("cargo.schema.json"),
        r#"{"type":"object","properties":{"package":{"type":"object","properties":{"edition":{"type":"string","enum":["2021","2024"],"description":"Rust language edition."}}}}}"#,
    )
    .unwrap();
    let source = dir.join("Cargo.toml");
    let header = "#:schema ./cargo.schema.json\n[package]\nname = \"demo\"\n";
    let text = format!("{header}edition = \"2024\"\n");
    std::fs::write(&source, &text).unwrap();

    let mut definition = ServerDefinition::new("taplo");
    definition.args = vec!["lsp".into(), "stdio".into()];
    let client = Client::start(&SystemLauncher, &definition, &dir, LogSink::new(), |_| {}).unwrap();
    let capabilities = client.initialize(&dir, None, None, &[]).unwrap();
    assert!(
        capabilities["hoverProvider"].is_boolean() || capabilities["hoverProvider"].is_object()
    );
    assert!(capabilities["completionProvider"].is_object());
    client.did_open(&source, "toml", 1, &text).unwrap();

    let at = |character| {
        json!({
            "textDocument": { "uri": uri::from_path(&source) },
            "position": { "line": 3, "character": character },
        })
    };
    let hover: Value = client.request("textDocument/hover", at(3)).unwrap();
    assert!(
        hover.to_string().contains("Rust language edition."),
        "{hover}"
    );

    let current = format!("{header}edition = \n");
    client.did_change(&source, 2, &current).unwrap();
    let result: Value = client.request("textDocument/completion", at(10)).unwrap();
    let suggestions = result
        .as_array()
        .or_else(|| result["items"].as_array())
        .expect("completion list");
    for expected in ["2021", "2024"] {
        assert!(
            suggestions.iter().any(|item| item["label"]
                .as_str()
                .is_some_and(|label| label.trim_matches('"') == expected)),
            "{result}"
        );
    }
    client.shutdown();
    std::fs::remove_dir_all(&dir).unwrap();
}
