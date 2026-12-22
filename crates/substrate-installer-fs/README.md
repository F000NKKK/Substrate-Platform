# substrate-installer-fs

**English** | [Русский](README.ru.md) | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-installer-fs.svg)](https://crates.io/crates/substrate-installer-fs) [![docs.rs](https://docs.rs/substrate-installer-fs/badge.svg)](https://docs.rs/substrate-installer-fs)

```sh
cargo add substrate-installer-fs@0.1.4
```

An installer on the real file system: where things go under a home folder, moving a staging folder into place, and installing a platform's programs with their launcher.

**Layer and context:** infra · installer

- For: `HomeLayout`, the `InstallLayout` port rooted at one home folder
  (`products/<id>/<version>`, `components/<id>/<version>`, `cache/…`,
  `staging/…`); `DiskFiles`, the `InstallFiles` port (a promotion keeps the old
  folder until the new one is in place, falls back to copy across disks, and
  records `Contents/Home` for a macOS bundle); `HostProducts`, the
  `ProductInstaller` port: on Linux an `AppImage` or a Debian package's files
  plus a `.desktop` entry, on Windows the setup run silently, on macOS the
  `.app` unpacked and linked into `~/Applications`.
- Not for: unpacking archives (`HostProducts` is given an `Unpacker`, such as
  [`substrate-installer-archive`](../substrate-installer-archive/README.md)),
  downloading, running rustup or cargo (`ToolRunner`), or keeping the records
  (`InstalledStore`).

Platform code is in a folder per platform under `products/`. What to write is
decided by pure plans that are tested on every host: `plan_launcher` (the
`.desktop` entry's path and text), the silent setup's command line and the
application link.

## Usage

```rust
use substrate_installer_app::ports::placement::{InstallFiles, InstallLayout};
use substrate_installer_fs::{DiskFiles, HomeLayout};

let home = tempfile::tempdir()?;
let layout = HomeLayout::new(home.path());
let destination = home.path().join("components/jdk/21");
let staging = layout.staging(&destination);
std::fs::create_dir_all(&staging)?;
std::fs::write(staging.join("release"), "21")?;

let placed = DiskFiles.promote(&staging, &destination)?;
assert_eq!(std::fs::read_to_string(placed.join("release"))?, "21");
# Ok::<(), Box<dyn std::error::Error>>(())
```

## Notes

- A version or file name with a `/` or `..` is made safe to be one folder
  name, so it cannot step out of its folder.
- A setup's output is not read (a silent setup prints none); cancelling kills
  the setup, pausing waits at the next look while it goes on.
- The desktop's caches (`update-desktop-database`, `kbuildsycoca`) are
  refreshed after a launcher change unless `DesktopCaches::Leave`.
- The product's icon is listed when `icon.png` is in its folder; fetching it
  is not done here.

## Depends on / used by

- Direct workspace dependencies: [`substrate-installer-app`](../substrate-installer-app/README.md), [`substrate-installer-domain`](../substrate-installer-domain/README.md).
- Build-time workspace dependencies: None.
- Development and test dependencies: None.
- Referenced by workspace manifests: None.

## License

AGPL-3.0-only; see [LICENSE](../../LICENSE).

## First launch

`HostProducts::place_running` retains a local `RunningProduct` without a download:
Linux takes the original `APPIMAGE`, macOS takes the complete `.app`, and Windows
records the executable already placed by NSIS. Copies are staged before replacing
the destination. Starting the retained copy repairs its desktop launcher without
replacing its own files.

A host retaining its running installer can call `HostProducts::place_running_presented` with
`RunningPresentation`: its GTK application id, description and bundled PNG. The icon is copied
beside the retained program and the desktop file uses that stable application id. Repeating
placement repairs the metadata and removes the legacy entry just written by `place_running`.
The original method remains available for callers without bundled presentation metadata.
