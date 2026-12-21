//! Parsing the list of languages.

use std::collections::BTreeSet;

use substrate_lsp_domain::{Language, Languages, LspError};

use crate::language_file_dto::LanguageFileDto;

/// Parses the list of languages from TOML, in the order of their ids.
///
/// # Errors
///
/// The text is not TOML of that shape.
pub fn parse_languages(text: &str) -> Result<Languages, LspError> {
    let file: LanguageFileDto = toml::from_str(text).map_err(|error| LspError::InvalidList {
        reason: error.message().to_string(),
    })?;
    let languages: Vec<Language> = file
        .language
        .into_iter()
        .map(|(id, language)| language.into_language(id))
        .collect();
    for language in &languages {
        if let Some(server) = &language.server {
            if server
                .preparation
                .as_ref()
                .is_some_and(|step| !step.is_valid())
            {
                return Err(LspError::InvalidList {
                    reason: format!("invalid workspace preparation in {}", language.id),
                });
            }
            let mut names = BTreeSet::new();
            for command in &server.client_commands {
                if command.name.trim().is_empty() || !names.insert(&command.name) {
                    return Err(LspError::InvalidList {
                        reason: format!("invalid or duplicate client command in {}", language.id),
                    });
                }
            }
        }
    }
    Ok(Languages::new(languages))
}

#[cfg(test)]
mod tests {
    use std::path::Path;

    use serde_json::json;
    use substrate_lsp_domain::messages;
    use substrate_message::Message;

    use super::*;

    const LIST: &str = r#"
        [language.rust]
        extensions = ["rs"]
        server = { command = "/opt/bin/rust-analyzer", client_commands = [{ name = "example.showReferences", action = "show_references" }] }

        [language.toml]
        extensions = [".toml"]
        file_names = ["Cargo.lock"]

        [language.python]
        extensions = ["py"]
        server = { command = "pyright-langserver", args = ["--stdio"], initialization_options = { a = 1 } }
    "#;

    #[test]
    fn a_list_becomes_languages_and_servers() {
        let languages = parse_languages(LIST).unwrap();
        let id = |p: &str| languages.for_path(Path::new(p)).map(|l| l.id.as_str());
        assert_eq!(id("src/MAIN.RS"), Some("rust"));
        assert_eq!(id("Cargo.toml"), Some("toml"));
        assert_eq!(id("Cargo.lock"), Some("toml"));
        assert_eq!(id("notes.txt"), None);

        let rust = languages.find("rust").unwrap().server.as_ref().unwrap();
        assert_eq!(rust.name(), "rust-analyzer");
        assert_eq!(rust.client_commands[0].name, "example.showReferences");
        assert_eq!(rust.client_commands[0].action.name(), "showReferences");
        let python = languages.find("python").unwrap().server.as_ref().unwrap();
        assert_eq!(python.args, ["--stdio"]);
        assert_eq!(python.initialization_options, Some(json!({ "a": 1 })));
        assert!(languages.find("toml").unwrap().server.is_none());
    }

    #[test]
    fn unknown_client_actions_are_rejected() {
        let list = r#"
          [language.example]
          extensions = ["ex"]
          server = { command = "example", client_commands = [{ name = "example.unknown", action = "arbitrary_shell" }] }
        "#;
        assert!(parse_languages(list).is_err());
    }

    #[test]
    fn duplicate_client_command_names_are_rejected() {
        let list = r#"
          [language.example]
          extensions = ["ex"]
          [language.example.server]
          command = "example"
          client_commands = [
            { name = "example.refs", action = "show_references" },
            { name = "example.refs", action = "show_references" }
          ]
        "#;
        assert!(parse_languages(list).is_err());
    }

    #[test]
    fn declarative_preparation_is_parsed_and_validated() {
        let list = r#"
          [language.example]
          extensions = ["ex"]
          [language.example.server]
          command = "analyzer"
          preparation = { marker = "project.toml", command = "prepare-tool", args = ["prepare", "--json"], result_field = "manifestPath", initialization_array = "linkedProjects", timeout_ms = 5000 }
        "#;
        let parsed = parse_languages(list).unwrap();
        let server = parsed.find("example").unwrap().server.as_ref().unwrap();
        let prep = server.preparation.as_ref().unwrap();
        assert_eq!(prep.command, "prepare-tool");
        assert_eq!(prep.args, ["prepare", "--json"]);
        assert_eq!(prep.initialization_array, "linkedProjects");
        assert!(parse_languages(&list.replace("5000", "30001")).is_err());
        assert!(parse_languages(&list.replace("project.toml", "../project.toml")).is_err());
        assert!(parse_languages(&list.replace("prepare-tool", "./prepare-tool")).is_err());
    }

    #[test]
    fn an_empty_list_is_no_languages() {
        assert_eq!(parse_languages("").unwrap().all(), []);
    }

    #[test]
    fn a_bad_list_says_why() {
        let error = parse_languages("[language.rust]\nextension = [\"rs\"]").unwrap_err();
        assert_eq!(Message::from(error).text, messages::INVALID_LIST);
    }
}
