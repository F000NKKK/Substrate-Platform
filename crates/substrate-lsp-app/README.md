# substrate-lsp-app

**English** | [Русский](README.ru.md) | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-lsp-app.svg)](https://crates.io/crates/substrate-lsp-app) [![docs.rs](https://docs.rs/substrate-lsp-app/badge.svg)](https://docs.rs/substrate-lsp-app)

Version shown is the 0.7 candidate source version. Until publication, use the matching path dependency from this checkout; the `cargo add` command is for the published version.

```sh
cargo add substrate-lsp-app@0.5.0
```

A running language server spoken to over the Language Server Protocol
(`Client`): requests matched to their responses by id, notifications both ways,
the server's own requests answered (semantic-token, `CodeLens` and inlay-hint refresh reach
the notification listener), the document lifecycle
(`didOpen`/`didChange`/`didClose`) and the `initialize`…`exit` handshake. The
caller supplies any explicitly supported client-command IDs during
initialization; the language server can announce them through the shared
experimental commands capability.

**Layer and context:** app · language-server

- For: protocol plumbing only. Params and results stay JSON; the editor that
  asked for a completion reads it. The server's process is started through the
  run context's `ServiceLauncher` port and its log is a `LogSink`.
- Not for: the languages and their servers (`substrate-lsp-domain`) or reading
  the product's list of them (`substrate-lsp-toml`).

## Usage

```rust
use substrate_lsp_app::Client;

// Over any pair of streams: here, a pipe that nothing answers on.
let (input, _server_end) = std::io::pipe()?;
let (_client_end, output) = std::io::pipe()?;
let client = Client::connect("fake-ls", input, output, |_notification| {});
assert_eq!(client.name(), "fake-ls");
# Ok::<(), std::io::Error>(())
```

## 0.7.0 candidate source

In the 0.7 candidate source, `Client::initialize_with_features` accepts `ClientFeatures` (semantic tokens, supported client commands, resource creation). The original `initialize` continues to advertise text-only edits. Enable resource creation only when the entire host can validate and apply it. The LSP client advertises folding, formatting, code action/resolve, and navigation capabilities; the product must honor the server's returned support. Actual rust-analyzer integration is tested separately from mocked streams.

## Depends on / used by

- Direct workspace dependencies: [`substrate-framing`](../substrate-framing/README.md), [`substrate-lock`](../substrate-lock/README.md), [`substrate-lsp-domain`](../substrate-lsp-domain/README.md), [`substrate-run-app`](../substrate-run-app/README.md), [`substrate-run-domain`](../substrate-run-domain/README.md).
- Build-time workspace dependencies: None.
- Development and test dependencies: [`substrate-message`](../substrate-message/README.md), [`substrate-run-process`](../substrate-run-process/README.md).
- Referenced by workspace manifests: [`tauri-plugin-substrate`](../../tauri-plugin/README.md).

## License

AGPL-3.0-only; see [LICENSE](../../LICENSE).
