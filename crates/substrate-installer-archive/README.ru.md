# substrate-installer-archive

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-installer-archive.svg)](https://crates.io/crates/substrate-installer-archive) [![docs.rs](https://docs.rs/substrate-installer-archive/badge.svg)](https://docs.rs/substrate-installer-archive)

ArchiveUnpacker реализует Unpacker для zip, tar.gz, tar.xz и файлов Debian-пакетов из файла или потока без внешних программ. Может убрать верхний каталог; сохраняет обычные Unix-разрешения и ссылки, но не setuid/setgid; учитывает CancelToken между элементами и блоками. Абсолютные пути, .., ссылки наружу и запись через ссылки отклоняются с UnpackError::EntryEscapes. Не загружает архив и не выбирает место установки.

**Слой и контекст:** infra · installer

## Установка

Указана версия исходников кандидата 0.7. До публикации используйте соответствующую path-зависимость из checkout; команда `cargo add` предназначена для опубликованной версии.

```sh
cargo add substrate-installer-archive@0.1.3
```

## Пример использования

```rust
use std::io::Write;

use substrate_installer_app::control::CancelToken;
use substrate_installer_app::ports::unpacking::{Strip, UnpackRequest, Unpacker};
use substrate_installer_archive::ArchiveUnpacker;
use substrate_installer_domain::releases::ArchiveKind;

// A tar.gz with one file, `top/bin/tool`.
let mut tar = tar::Builder::new(Vec::new());
let mut header = tar::Header::new_gnu();
header.set_size(2);
header.set_mode(0o755);
tar.append_data(&mut header, "top/bin/tool", &b"hi"[..])?;
let mut gz = flate2::write::GzEncoder::new(Vec::new(), flate2::Compression::fast());
gz.write_all(&tar.into_inner()?)?;
let bytes = gz.finish()?;

let folder = tempfile::tempdir()?;
let request = UnpackRequest {
    kind: ArchiveKind::TarGz,
    destination: folder.path(),
    strip: Strip::DropTopFolder,
};
ArchiveUnpacker.unpack_stream(&mut &bytes[..], &request, &CancelToken::new())?;
assert_eq!(std::fs::read(folder.path().join("bin/tool"))?, b"hi");
# Ok::<(), Box<dyn std::error::Error>>(())
```

## Исходники кандидата 0.7.0

Кандидат 0.7 обновляет реализацию xz на Rust до lzma-rust2 0.26 (0.26.1 в проверенном lock-файле). Поддержка форматов и ограничения путей и ссылок сохраняются.

## Связи с крейтами

- Прямые зависимости рабочего пространства: [`substrate-installer-app`](../substrate-installer-app/README.ru.md), [`substrate-installer-domain`](../substrate-installer-domain/README.ru.md).
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: Нет.
- Ссылаются манифесты крейтов: Нет.

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
