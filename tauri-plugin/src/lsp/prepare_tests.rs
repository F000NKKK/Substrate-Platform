use std::io::Cursor;
use std::sync::atomic::{AtomicUsize, Ordering};

use serde_json::json;
use substrate_run_app::ports::{ChildProcess, ExitReport, Launched};
#[cfg(unix)]
use substrate_run_process::SystemLauncher;

use super::*;

struct Child {
    success: bool,
    runs_forever: bool,
}

impl ChildProcess for Child {
    fn try_wait(&mut self) -> io::Result<Option<ExitReport>> {
        Ok((!self.runs_forever).then(|| ExitReport {
            success: self.success,
            code: Some(i32::from(!self.success)),
            description: "fixture".into(),
        }))
    }
    fn kill_tree(&mut self) {
        self.runs_forever = false;
    }
}

struct Launcher {
    launches: AtomicUsize,
    output: Vec<u8>,
    success: bool,
    runs_forever: bool,
}

impl ProcessLauncher for Launcher {
    fn launch(&self, _: &Task) -> io::Result<Launched> {
        self.launches.fetch_add(1, Ordering::Relaxed);
        Ok(Launched {
            child: Box::new(Child {
                success: self.success,
                runs_forever: self.runs_forever,
            }),
            stdout: Some(Box::new(Cursor::new(self.output.clone()))),
            stderr: Some(Box::new(Cursor::new(b"fixture failure".to_vec()))),
        })
    }
}

fn launcher(output: Vec<u8>) -> Launcher {
    Launcher {
        launches: AtomicUsize::new(0),
        output,
        success: true,
        runs_forever: false,
    }
}

fn definition() -> ServerDefinition {
    let mut definition = ServerDefinition::new("analyzer");
    definition.preparation = Some(WorkspacePreparation {
        marker: "project.toml".into(),
        command: std::env::current_exe()
            .unwrap()
            .to_string_lossy()
            .into_owned(),
        args: vec!["prepare".into(), "--json".into()],
        result_field: "manifestPath".into(),
        initialization_array: "linkedProjects".into(),
        timeout_ms: 1000,
    });
    definition.initialization_options =
        Some(json!({"check": false, "linkedProjects": ["existing"]}));
    definition
}

fn fixture() -> (tempfile::TempDir, PathBuf) {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    std::fs::write(root.join("project.toml"), "").unwrap();
    let manifest = root.join("generated.toml");
    std::fs::write(&manifest, "").unwrap();
    (temp, manifest.canonicalize().unwrap())
}

#[test]
fn no_marker_does_not_run_preparation() {
    let root = tempfile::tempdir().unwrap();
    let definition = definition();
    let launcher = launcher(Vec::new());
    let options = initialization_options(&launcher, &definition, root.path()).unwrap();
    assert_eq!(options, definition.initialization_options);
    assert_eq!(launcher.launches.load(Ordering::Relaxed), 0);
}

#[test]
fn output_is_appended_without_discarding_other_options() {
    let (root, path) = fixture();
    let launcher = launcher(serde_json::to_vec(&json!({"manifestPath": path})).unwrap());
    let options = initialization_options(&launcher, &definition(), root.path())
        .unwrap()
        .unwrap();
    assert_eq!(
        options,
        json!({"check": false, "linkedProjects": ["existing", path]})
    );
    assert_eq!(launcher.launches.load(Ordering::Relaxed), 1);
}

#[test]
fn rejects_malformed_relative_escaped_and_oversized_output() {
    let (root, _) = fixture();
    let outside = tempfile::NamedTempFile::new().unwrap();
    for output in [
        b"not-json".to_vec(),
        br#"{"manifestPath":"relative.toml"}"#.to_vec(),
        serde_json::to_vec(&json!({"manifestPath": outside.path()})).unwrap(),
        vec![0; 257 * 1024],
    ] {
        assert!(initialization_options(&launcher(output), &definition(), root.path()).is_err());
    }
}

#[test]
fn rejects_failed_and_timed_out_processes() {
    let (root, _) = fixture();
    let mut launch = launcher(Vec::new());
    launch.success = false;
    let err = initialization_options(&launch, &definition(), root.path()).unwrap_err();
    assert!(err.to_string().contains("fixture failure"));
    launch.runs_forever = true;
    let mut definition = definition();
    definition.preparation.as_mut().unwrap().timeout_ms = 25;
    let timeout_error = initialization_options(&launch, &definition, root.path()).unwrap_err();
    assert!(timeout_error.to_string().contains("timed out"));
}

#[test]
fn rejects_workspace_controlled_executable() {
    let (root, path) = fixture();
    let mut definition = definition();
    definition.preparation.as_mut().unwrap().command = path.to_string_lossy().into_owned();
    let launcher = launcher(Vec::new());
    assert!(initialization_options(&launcher, &definition, root.path()).is_err());
    assert_eq!(launcher.launches.load(Ordering::Relaxed), 0);
}

#[cfg(unix)]
#[test]
fn real_executable_runs_without_shell_expansion() {
    let (root, path) = fixture();
    let Some(program) = executable("printf", root.path()).ok() else {
        return;
    };
    let mut definition = definition();
    let step = definition.preparation.as_mut().unwrap();
    step.command = program.to_string_lossy().into_owned();
    step.args = vec!["%s".into(), json!({"manifestPath": path}).to_string()];
    assert!(initialization_options(&SystemLauncher, &definition, root.path()).is_ok());
}

#[test]
fn duplicate_starts_prepare_only_once() {
    use substrate_lsp_app::Client;

    use super::super::server::{Generation, Server};
    use super::super::servers::ServerSlot;

    let (root, path) = fixture();
    let launch = launcher(serde_json::to_vec(&json!({"manifestPath": path})).unwrap());
    let definition = definition();
    let slot = ServerSlot::default();
    let (input, _writer) = io::pipe().unwrap();
    let first = slot
        .start("fixture", || {
            let options = initialization_options(&launch, &definition, root.path())?.unwrap();
            Ok(Server {
                client: Client::connect("fixture", input, io::sink(), |_| {}),
                capabilities: options,
                generation: Generation::default(),
            })
        })
        .unwrap();
    let second = slot
        .start("fixture", || {
            initialization_options(&launch, &definition, root.path())?;
            panic!("a healthy server must be reused");
        })
        .unwrap();
    assert_eq!(first, second);
    assert_eq!(launch.launches.load(Ordering::Relaxed), 1);
}
