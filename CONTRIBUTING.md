# Contributing to Substrate-Platform

Thanks for wanting to help with Substrate Platform, the generic IDE core. Bug reports, ideas, documentation
fixes and code are all welcome.

## Reporting a bug

Open an [issue](https://github.com/F000NKKK/Substrate-Platform/issues/new/choose) with:

- what you did, what you expected and what happened instead;
- your operating system and the Substrate-Platform version (or commit);
- the log or a screenshot, if there is one.

Search the existing issues first — someone may have reported it already.
Security problems are not reported in issues: see [SECURITY.md](SECURITY.md).

## Suggesting a feature

Open an issue describing the problem you want solved before writing a lot of
code, so we can agree on the approach first.

## Making a change

1. Fork the repository and create a branch from `master`.
2. Make the change. It is done when it meets the project's quality requirements
   (see [Craftbook](https://github.com/F000NKKK/Craftbook/blob/main/rust/08-testing-and-quality.md)):
   tests for the new behaviour, every bug fix with a regression test, public
   items documented, [`docs/glossary.md`](docs/glossary.md) and
   [`docs/context-map.md`](docs/context-map.md) current.
3. Check that the gates pass (they are what CI runs,
   [`.github/workflows/quality.yml`](.github/workflows/quality.yml)):

   ```bash
   cargo fmt --all --check
   cargo clippy --workspace --all-targets --all-features -- -D warnings
   cargo install cargo-craftcheck --version 2.0.0-rc9 --locked
   cargo craftcheck check
   cargo craftcheck deps
   cargo test --workspace --all-features
   cargo llvm-cov --workspace --all-features --json --summary-only --output-path coverage.json
   python3 .github/scripts/coverage_floors.py coverage.json
   cargo deny check
   (cd ui && npm ci && npm run typecheck && npm test)
   ```

   Tests run with `--all-features`: the plugin's contexts are features, and plain
   `cargo test` skips most of them. `tauri-plugin` needs GTK and WebKitGTK
   on Linux (`libgtk-3-dev libwebkit2gtk-4.1-dev libsoup-3.0-dev
   libayatana-appindicator3-dev librsvg2-dev`).

   Craftbook's clippy lint set is `deny` in the workspace and CI runs clippy
   with `-D warnings`: a change adds no warning. Where a lint cannot be met,
   use a narrowly scoped lint exception with a documented reason when justified. rustc's own
   lints stay `warn`, except `missing_docs`, `unsafe_code`,
   `unused_qualifications`, `missing_debug_implementations`,
   `unreachable_pub` and `elided_lifetimes_in_paths`, which are `deny`: a
   product building Substrate by path sees its warnings, so these stay at
   zero in every feature combination. `craftcheck` reports no
   finding at all, with no baseline. Coverage only goes up.
4. Open a pull request that explains what changed and why.

Substrate stays generic: no Yog-specific formats or logic, only infrastructure any IDE could use.

Dependency warnings are interpreted in [Dependency audit](docs/dependency-audit.md); do not suppress them or weaken the shared policy to clean up logs. For the next release, update all three language editions and keep crate versions and dependency examples aligned with manifests.

## Style

- Rust follows [Craftbook](https://github.com/F000NKKK/craftbook), our
  engineering handbook: files and modules, functions, naming, types and
  errors, docs, tests. Where it is silent, code reads like the code around it.
- Rust is formatted with `cargo fmt` (`rustfmt.toml`); TypeScript follows the existing formatting.
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/):
  `feat(scope): …`, `fix(scope): …`, `docs: …`, `build(deps): …`, `chore: …`;
  the scope is the context (`source-control`, `search`, `run`, `terminal`, …).
- The project is in active development: an outdated API is replaced, not kept
  alongside the new one.

## License

The project is dual-licensed (AGPL-3.0 and a [commercial license](COMMERCIAL-LICENSE.md)).
By contributing you agree that your contribution is licensed under the
[AGPL-3.0](LICENSE) and may also be distributed under the commercial license.

## Code of conduct

Everyone taking part is expected to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
