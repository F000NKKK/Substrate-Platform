//! Exercise the real XML server: `cargo test -p substrate-lsp-app --test lemminx -- --ignored`.
use serde_json::{Value, json};
use substrate_lsp_app::Client;
use substrate_lsp_domain::{ServerDefinition, uri};
use substrate_run_app::LogSink;
use substrate_run_process::SystemLauncher;

const SCHEMA: &str = r#"<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema">
  <xs:element name="catalog">
    <xs:complexType><xs:sequence>
      <xs:element name="widget">
        <xs:annotation><xs:documentation>Widget entry in this catalog.</xs:documentation></xs:annotation>
        <xs:complexType><xs:attribute name="mode">
          <xs:simpleType><xs:restriction base="xs:string">
            <xs:enumeration value="strict"/><xs:enumeration value="normal"/>
          </xs:restriction></xs:simpleType>
        </xs:attribute></xs:complexType>
      </xs:element>
    </xs:sequence></xs:complexType>
  </xs:element>
</xs:schema>"#;
const OPEN: &str = r#"<catalog xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="./catalog.xsd">"#;

#[test]
#[ignore = "needs native lemminx on PATH"]
fn lemminx_serves_element_docs_and_attribute_values_from_local_xsd() {
    let dir = std::env::temp_dir().join(format!("substrate-lemminx-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    std::fs::write(dir.join("catalog.xsd"), SCHEMA).unwrap();
    let source = dir.join("catalog.xml");
    let text = format!("{OPEN}\n  <widget mode=\"strict\"/>\n</catalog>\n");
    std::fs::write(&source, &text).unwrap();

    let definition = ServerDefinition::new("lemminx");
    let options = json!({"settings":{"xml":{
        "downloadExternalResources":{"enabled":false},
        "validation":{"resolveExternalEntities":false}
    }}});
    let client = Client::start(&SystemLauncher, &definition, &dir, LogSink::new(), |_| {}).unwrap();
    let capabilities = client.initialize(&dir, Some(options), None, &[]).unwrap();
    assert!(capabilities["completionProvider"].is_object());
    client.did_open(&source, "xml", 1, &text).unwrap();
    let at = |character| {
        json!({
            "textDocument": { "uri": uri::from_path(&source) },
            "position": { "line": 1, "character": character },
        })
    };
    let hover: Value = client.request("textDocument/hover", at(5)).unwrap();
    assert!(
        hover.to_string().contains("Widget entry in this catalog."),
        "{hover}"
    );

    let current = format!("{OPEN}\n  <widget mode=\"\"/>\n</catalog>\n");
    client.did_change(&source, 2, &current).unwrap();
    let result: Value = client.request("textDocument/completion", at(16)).unwrap();
    let items = result
        .as_array()
        .or_else(|| result["items"].as_array())
        .expect("completion list");
    for expected in ["strict", "normal"] {
        assert!(
            items.iter().any(|item| item["label"] == expected),
            "{result}"
        );
    }
    client.shutdown();
    std::fs::remove_dir_all(&dir).unwrap();
}
