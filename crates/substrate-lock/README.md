# substrate-lock

**English** | [Русский](README.ru.md) | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-lock.svg)](https://crates.io/crates/substrate-lock) [![docs.rs](https://docs.rs/substrate-lock/badge.svg)](https://docs.rs/substrate-lock)

```sh
cargo add substrate-lock@0.1.1
```

Locks that outlive a panic: `Locked` and `ReadWrite` give a `Mutex`'s or
`RwLock`'s guard whether or not a thread panicked while holding it.

**Layer and context:** shared kernel · lock

- For: state shared between threads that must go on after a panicking
  callback (a log, a registry of sessions): the data is as it last was.
- Not for: data a panic can leave half-written; use `lock()` and decide.

## Usage

```rust
use std::sync::Mutex;

use substrate_lock::Locked;

let counter = Mutex::new(1);
*counter.locked() += 1;
assert_eq!(*counter.locked(), 2);
assert_eq!(*counter.try_locked().unwrap(), 2);
```

## Depends on / used by

Depends on nothing in the workspace. Used by the contexts' app and adapter
crates, by [`tauri-plugin-substrate`](../../tauri-plugin/README.md) and by
products.

## License

AGPL-3.0-only or a separate commercial agreement; see [LICENSE](https://github.com/F000NKKK/Substrate-Platform/blob/master/LICENSE)
and [COMMERCIAL-LICENSE.md](https://github.com/F000NKKK/Substrate-Platform/blob/master/COMMERCIAL-LICENSE.md).
