//! A trusted product catalog may declare a one-shot preparation step.

use std::path::Path;

/// Prepares an analyzer's workspace before its initialize handshake.
///
/// All strings are literal product configuration, never project content.
/// The process reports an absolute file path in a JSON object; the path
/// becomes an entry in one initialization-options array.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WorkspacePreparation {
    /// A file name directly under the workspace root that enables this step.
    pub marker: String,
    /// An executable name on PATH, or an absolute executable path.
    pub command: String,
    /// Literal process arguments, without shell expansion.
    pub args: Vec<String>,
    /// Top-level JSON stdout property containing the generated path.
    pub result_field: String,
    /// Top-level initialization-options array to append the path to.
    pub initialization_array: String,
    /// Maximum duration in milliseconds, between 1 and 30,000.
    pub timeout_ms: u64,
}

impl WorkspacePreparation {
    /// Validates the bounds and names before any process starts.
    #[must_use]
    pub fn is_valid(&self) -> bool {
        let marker = Path::new(&self.marker);
        let command = Path::new(&self.command);
        !self.marker.is_empty()
            && marker
                .file_name()
                .is_some_and(|name| name == self.marker.as_str())
            && !self.marker.contains(['/', '\\'])
            && !self.command.trim().is_empty()
            && (command.is_absolute() || is_executable_name(&self.command))
            && !self.result_field.trim().is_empty()
            && !self.initialization_array.trim().is_empty()
            && (1..=30_000).contains(&self.timeout_ms)
    }
}

fn is_executable_name(name: &str) -> bool {
    name != "."
        && name != ".."
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '-' | '.'))
}
