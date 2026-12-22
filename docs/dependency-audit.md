# Dependency audit

English | [Русский](dependency-audit.ru.md) | [简体中文](dependency-audit.zh-CN.md)

Run `cargo deny check` at the workspace root with Cargo.lock committed; the CI also runs Craftbook policy checks. A license-not-encountered warning means an allowed license from the common Craftbook policy is absent in this graph, not an unlicensed package or a vulnerability. Keep the shared permissive-license allow-list aligned with Craftbook rather than pruning it per platform. Denied licenses, yanked dependencies, unknown sources and non-ignored advisories remain failures.

A multiple-version warning identifies distinct semver versions in the resolved graph. At candidate revision f469252, Cargo.lock contains 38 names having more than one version (the complete target graph, not the number of duplicate binaries). Examples: older base64 from swift-rs; bitflags 1 from WebKitGTK/portable-pty; old sha2 from Tauri codegen/wry; ring and Tauri require separate getrandom versions; GTK macros retain older proc-macro-crate/syn families; third-party consumers use windows-sys 0.45, 0.52, 0.61 and 0.101. The workspace directly uses sha2 0.11 and windows-sys 0.101. Upgrading our direct dependency cannot change incompatible constraints of external consumers.

Use `cargo tree -d --workspace --all-features` and `cargo tree -i NAME@VERSION --workspace --all-features` to investigate. Remove an unused direct dependency or upgrade a compatible upstream consumer when actual tests justify it. Do not force incompatible versions, add broad advisory exceptions, hide duplicates, or weaken license/source policy to make reports look clean. The existing proc-macro-error advisory exception is documented in deny.toml and belongs to Tauri's glib-macros build dependency. Reassess it when upstream replaces that dependency.

For the 0.7 candidate the dependency changes passed the current quality and Windows terminal workflows. The graph may change after future updates, so re-run the audit on the exact release commit.
