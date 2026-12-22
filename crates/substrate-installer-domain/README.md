# substrate-installer-domain

**English** | [Русский](README.ru.md) | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-installer-domain.svg)](https://crates.io/crates/substrate-installer-domain) [![docs.rs](https://docs.rs/substrate-installer-domain/badge.svg)](https://docs.rs/substrate-installer-domain)

```sh
cargo add substrate-installer-domain@0.1.2
```

An installer's vocabulary, the reusable core of an installer like Visual
Studio Installer: the `Catalog` of products, workloads and components (with
the installer's own entry), the closed `Source` enum saying where each is
published, `Release`s and their `Asset`s, a user's `Selection` (with the
`Why` of every component), the `Change`s and `Plan` that make a machine match
it, compatibility `Needs` and their `check`, the `InstalledSet`, and the
progress `Event`s. Ids, platforms, versions and digests are typed and checked
where they are made. Pure data and rules: no files, no network, no processes,
no `async`, no serde.

**Layer and context:** domain · installer

- For: describing what can be installed, what a selection changes and what
  happened.
- Not for: listing releases, downloading, unpacking, running tools or storing
  what is installed (`substrate-installer-app`'s ports, implemented by
  adapter crates), or reading a catalog file (an adapter).

## Usage

```rust
use substrate_installer_domain::versions::{Version, VersionRequirement};

let newer = Version::new("0.47.1")?;
let older = Version::new("v0.47")?;
assert!(newer.compare(&older).is_gt());
assert!(VersionRequirement::new(">=0.47.0, <0.48")?.matches(&newer));
# Ok::<(), substrate_installer_domain::versions::VersionError>(())
```

## Depends on / used by

- Direct workspace dependencies: None.
- Build-time workspace dependencies: None.
- Development and test dependencies: None.
- Referenced by workspace manifests: [`substrate-installer-app`](../substrate-installer-app/README.md), [`substrate-installer-data`](../substrate-installer-data/README.md), [`substrate-installer-archive`](../substrate-installer-archive/README.md), [`substrate-installer-fs`](../substrate-installer-fs/README.md), [`substrate-installer-http`](../substrate-installer-http/README.md), [`substrate-installer-process`](../substrate-installer-process/README.md).

## License

AGPL-3.0-only; see [LICENSE](../../LICENSE).
