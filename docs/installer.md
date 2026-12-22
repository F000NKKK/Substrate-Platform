# Installer

English | [Русский](installer.ru.md) | [简体中文](installer.zh-CN.md)

The `installer` context is the reusable engine of an installer like Visual
Studio Installer: products made of workloads, workloads made of components, a
live list of versions per component, a Modify window's checkboxes turned into
a plan, and a plan carried out with progress, pause and cancel. It is
extracted from Yog Installer's core and rebuilt on Craftbook's rules: ids,
platforms, versions, sources, errors and events are typed, not strings.

The installer contains a domain, an app layer and five infrastructure adapters:

| Crate | Layer | Holds |
|---|---|---|
| `substrate-installer-domain` | domain | the vocabulary and the rules; no I/O, no `async`, no serde |
| `substrate-installer-app` | app | the use cases and the ports (traits); tested with in-memory fakes of every port |
| `substrate-installer-http` | infra | `ReleaseSource` (GitHub releases and source archives, crates.io, toolchains) and `Downloader` (resumable, SHA-256 verified, cancellable, streamable) over `ureq`, with an `ETag` cache of JSON answers; the GitHub token is passed in |
| `substrate-installer-data` | infra | the installer's own files as Substrate Data, no TOML or JSON: the catalog from text (`installer`, `groups`, `products`, `workloads`, `components`, `revision`, `manifest`, `source` values tagged by `kind`: `github`, `git`, `crate`, `rustup`, `rust-targets`) into a checked `Catalog` (`parse_catalog`, `newer_revision`); a release's `{ requires: { id: ">=x" } }` into `Needs` (`parse_needs`); every problem is a typed error with its line, column, path and `SD…` code; and `InstalledStore` as one versioned binary file (`BinaryInstalledStore`, atomic write; a damaged or other-format file reads as an empty set with a typed `StoreWarning`) |
| `substrate-installer-process` | infra | `ToolRunner` over rustup and cargo (output streamed, paused with `SIGSTOP` to the process group, cancelled by killing the tree, rustup fetched by a documented bootstrap step) and `SystemDetector` (rustup toolchains and targets, `cargo install`ed crates the catalog's sources imply) |
| `substrate-installer-archive` | infra | `Unpacker` for zip, tar.gz, tar.xz (pure Rust) and a Debian package's files, from a file or a stream: drops the top folder, keeps Unix modes (without setuid/setgid) and links, checks the cancel token between entries and chunks, refuses `..`, absolute entries, links that point outside and writes through links (`EntryEscapes`); a zip stream is spooled to an unnamed file first, because a zip keeps modes and links at its end |
| `substrate-installer-fs` | infra | `InstallLayout` under one home folder (`products/<id>/<version>`, `components/<id>/<version>`, `cache/`, `staging/`), `InstallFiles` (the old folder is kept until the new one is in place, copy across disks, `Contents/Home` of a macOS bundle recorded) and `ProductInstaller` per platform (Linux `AppImage` or `.deb` plus a `.desktop` entry, Windows silent setup, macOS `.app` linked into `~/Applications`); archives go through an injected `Unpacker`, and the launcher, setup command and link are pure plans |

The composition root chooses the adapters and supplies the catalog, token, host
and installation directory. The catalog file format belongs to its adapter.

## Domain

| Module | What it holds |
|---|---|
| `ids` | `ComponentId`, `ProductId`, `WorkloadId`, `GroupId` (validated: lowercase ASCII, digits, `.`, `-`, `_`), `ItemId` (a product or a component) |
| `texts` | `Label`, `Description`, `IconRef`, `ProgramName` and the rules behind every validated text |
| `versions` | `Version` (lenient: `1.99`, `v0.6.1`, `21.0.5+11`; not semver is older and ordered as text), `VersionRequirement` (semver's `>=0.47.0, <0.48`) |
| `platforms` | `Os`, `Arch`, `PlatformTag` (`linux-x86_64`), `PlatformAssets`, `SystemLibrary`, `Host` |
| `releases` | `Release`, `Asset`, `Sha256`, `AssetName`, `AssetSuffix`, `HttpUrl`, `PublishedAt`, `ArchiveKind` |
| `sources` | `Source` (`non_exhaustive`: `GithubRelease`, `GitTag`, `CratesIo`, `Rustup`, `RustTargets`), `SystemPackage`, `SourceKind` and the names they use |
| `channel` | `Catalog` (checked: unique ids, dangling references named, requirement cycles refused), `Product`, `Workload`, `Component`, `Group`, `Installer` (the self entry), `Item`; the manifest file name is the catalog's |
| `choice` | `Selection` (workloads, unchecked, checked) and `Why` for every component it makes |
| `changes` | `Change` (install, update, remove), `dependency_order`, `derive`: managed things update and are removed, system-found ones count as installed and are left alone |
| `planning` | `Plan` (changes plus the release each takes), `Mode` |
| `compat` | `Needs`, `Chosen`, `Conflict`, `check` |
| `inventory` | `Installed`, `InstalledSet` (`newest`, `put`, `remove`), `Found`, `Origin` |
| `events` | `Event`, `Outcome` |

Adoptium and zig are deliberately not sources: `Source` is `non_exhaustive`, and
a product that needs another kind adds a variant with its port support.

## App

`listing` asks the sources what is published: `compatible` lists one item's
releases a host can install, `newest` asks the whole catalog side by side and
returns an `Available` (the newest release per item, and the sources that
failed). `plans` makes a `Plan`: `for_selection`, `for_program` (a product or the
installer), `for_removal`, `conflicts` against what releases need, and `survey`
(what the store records plus what the system detector finds). `installing::Installer`
applies a plan.

### Applying a plan

`Installer::apply(&plan, options, &cancel)` tells `Started`, then for each change
checks the cancel token, installs or removes, records the result in the store
(read once, written after each change) and tells `Installed` or `Removed`, then
tells `Finished` with an `Outcome` (completed, cancelled, failed). It stops at
the first error; what was done stays done and recorded.

- `InstallWhileDownloading`: a component whose download is an archive is
  unpacked into a staging folder while the bytes arrive (a pipe between
  `Downloader::stream` and `Unpacker::unpack_stream`, on a scoped thread), then
  the staging folder is promoted into place. Everything else is downloaded
  first, then installed.
- `DownloadAllThenInstall`: every file is downloaded before anything is
  installed; nothing changes if a download fails.
- An update installs the new version, then removes the old files unless the new
  one is in the same place or a tool replaces its own version (crates, rustup).
  A product loses its other versions too.
- Products and the installer entry are always downloaded and handed to the
  platform's `ProductInstaller`.
- Downloads leave the cache after install unless `DownloadCache::Keep`.

### Ports

All ports are blocking traits (`Send + Sync`), never `async`: the work runs on a
background thread. Each has an error enum of its own that keeps the adapter's
failure as its `source`.

| Port | Methods | Responsibility |
|---|---|---|
| `ReleaseSource` | `releases` | Available versions, newest first. |
| `Downloader` | `download`, `stream` | Resume, integrity, cancellation and progress. |
| `Unpacker` | `unpack_file`, `unpack_stream` | Safe extraction into staging. |
| `InstalledStore` | `read`, `write` | Installed inventory. |
| `ToolRunner` | `run` | Execute a typed tool command with control. |
| `InstallLayout` | `destination`, `cache_file`, `staging` | Pure placement decisions. |
| `InstallFiles` | `promote`, `remove` | Filesystem placement and removal. |
| `ProductInstaller` | `install`, `remove`, `forget_other_versions` | Platform-specific program installation. |
| `SystemDetector` | `detect` | Discover installed tools and components. |
| `EventSink` | `emit` | Record progress events. |

See the actual [ports API](https://docs.rs/substrate-installer-app/latest/substrate_installer_app/ports/)
for parameter and error types. The table is a responsibility map, not a second API definition.


`CancelToken` pauses and cancels: every step and every adapter calls
`check()` between chunks of work; it waits while paused and fails once
cancelled. `ToolCommand` is typed (`InstallToolchain`, `AddTargets`,
`InstallCrate`, ...) and the adapter renders the command line once; it also
fetches rustup first when a rustup command finds none. `ToolRunner` pauses and
kills the tool's whole process group.

## Product integration

This engine was extracted from Yog Installer. The platform supplies the generic
catalog, plans and ports; the application owns product catalogs, news and UI.
Check a consumer's actual dependencies before assuming an adapter or feature is
already integrated there.

## Open questions

- Reading a release's manifest (`Needs`) is an adapter's job (download the
  small asset named by `Catalog::manifest`, then `substrate-installer-data`'s
  `parse_needs`); `plans::conflicts` takes the parsed needs.
- A catalog file naming a source kind the domain has no variant for (Yog's
  `adoptium` and `zig`) is refused by `parse_catalog`, naming the kind and its
  line; those kinds come with their ports, or a product keeps them out of its
  catalog.
- Finding the `Host` (platform and system libraries) is an adapter's job too;
  the use cases take it as a value.
- Developer news (Yog Installer's recent releases of its own repos) is not in
  `listing`; it can be built from `compatible` by a product.

Linux private Debian installs resolve launcher icons from the extracted package’s
`usr/share/icons/hicolor/<size>/apps/<program>.png` when no explicit root `icon.png`
is supplied. The launcher uses an absolute path because private icons are not in
the system icon theme. This behavior is present in `substrate-installer-fs` 0.1.4.

The 0.7 candidate upgrades the archive backend to lzma-rust2 0.26; tar.xz and Debian archive extraction retain traversal and link restrictions. Product integration remains unchanged. See [archive adapter](../crates/substrate-installer-archive/README.md) and [dependency audit](dependency-audit.md).
