<div align="center">

<a id="top"></a>

# 🧱 Substrate Platform

### Нейтральное ядро для настольных инструментов в стиле IDE

[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](LICENSE)
[![Commercial license](https://img.shields.io/badge/commercial-available-blueviolet.svg)](COMMERCIAL-LICENSE.md)
[![Rust 1.100](https://img.shields.io/badge/Rust-1.100-orange.svg)](rust-toolchain.toml)
[![React 19](https://img.shields.io/badge/React-19-61DAFB.svg)](https://react.dev/)
[![CodeMirror 6](https://img.shields.io/badge/CodeMirror-6-D30707.svg)](https://codemirror.net/)

🇺🇸 [English](README.md) | 🇷🇺 **Русский** | 🇨🇳 [简体中文](README.zh-CN.md)

[Обзор](#-обзор) • [Rust-крейт](#-rust-крейт) • [UI-пакет](#-ui-пакет) • [Подключение](#-подключение) • [Разработка](#-разработка) • [Лицензия](#-лицензия)

</div>

---

## 📖 Обзор

**Substrate Platform** — общая основа для настольных программ, которые
выглядят и работают как IDE. Она ничего не знает о конкретном продукте:
примерно как IntelliJ Platform относится к IntelliJ IDEA, PyCharm или Rider.
Одно ядро, много продуктов поверх него.

Состоит из двух половин:

| Часть | Где | Что даёт |
|---|---|---|
| 🦀 **Rust-крейты** `substrate-*` | [`crates/`](crates) | Запуск процессов и workflow, журнал вывода, PTY-терминалы, работа с файлами, модель проектов и решений, языковые серверы, адаптеры отладки, система управления версиями, поиск. Без UI. |
| ⚛️ **UI-пакет** `substrate-platform-ui` | [`ui/`](ui) | Оконная оболочка с докингом, редакторы, виджеты, диалоги, настройки, темы и локализация для React. Своего бэкенда не имеет. |

Предметную логику продукт приносит сам: свои форматы файлов, типы проектов,
шаблоны workflow и команды. Substrate даёт только то, что нужно любой IDE.

Первый продукт на этой платформе —
[Yog-IDLE](https://github.com/F000NKKK/Yog-IDLE) (приложение на Tauri,
использует обе половины).

<p align="center"><img src="docs/images/shell.ru.png" alt="Yog IDLE: визуальный конструктор и XML-редактор, обозреватель проекта, закреплённые панели и строка состояния" width="900"></p>

```mermaid
flowchart LR
    subgraph product["Ваш продукт"]
        ui["React UI<br/>свои редакторы и панели"]
        be["Команды бэкенда<br/>(например, Tauri)"]
    end
    subgraph sp["Substrate Platform"]
        spui["substrate-platform-ui<br/>оболочка · редакторы · виджеты"]
        sprs["substrate-* crates<br/>terminal · fs · project · state"]
    end
    ui --> spui
    be --> sprs
    ui <-- "invoke / события" --> be
```

## 🦀 Rust-крейт

Rust-часть — набор крейтов в [`crates/`](crates), по группе на контекст и слой (domain, app, адаптер; слои и связи в [`CraftBook.toml`](CraftBook.toml), словарь в [`docs/context-map.md`](docs/context-map.ru.md)). Крейта-фасада нет: продукт зависит от нужных ему крейтов, а Tauri-плагин `tauri-plugin-substrate` ([`tauri-plugin/`](tauri-plugin)) связывает их с командами за Cargo-features (`dap`, `fs`, `git`, `lsp`, `search`, `state`, `terminal`). Языки `lsp` и адаптеры `dap` задаёт продукт через `Options::languages` и `Options::adapters`.

| Контекст | Крейты | Что делает |
|---|---|---|
| общее ядро | [`substrate-message`](crates/substrate-message), [`substrate-lock`](crates/substrate-lock), [`substrate-framing`](crates/substrate-framing) | `Message` (текст для пользователя как шаблоны, которые переводит UI) и макрос `messages!`; `Locked`/`ReadWrite` (блокировки, переживающие панику); кадрирование Content-Length. |
| workspace | `substrate-workspace-domain`, `-app`, `-fs` | Открытые пользователем папки (пути вне их отклоняются), их просмотр, изменение и наблюдение, бинарные форматы продукта как текст (`TextViews`). Порт — `PathResolver`. |
| run | `substrate-run-domain`, `-app`, `-process`, `-toml` | Задачи с построчным выводом в `LogSink`, workflow из них (шаги по порядку, вложенные workflow, `${var}`), порты `ProcessLauncher` и `ServiceLauncher`, `SystemLauncher` (убивает деревья процессов; единственный `unsafe`). |
| installer | `substrate-installer-domain`, `-app`, `-http`, `-data`, `-process`, `-archive`, `-fs` | Движок установщика вроде Visual Studio Installer: каталог продуктов, рабочих нагрузок и компонентов, типизированные источники и релизы, выбор и план, совместимость, получение списка, планирование и применение через порты (`ReleaseSource`, `Downloader`, `Unpacker`, `InstalledStore`, `ToolRunner`, …). Адаптеры HTTP, архивов, файловой системы, процессов и Substrate Data реализованы. См. [`docs/installer.md`](docs/installer.ru.md). |
| process | [`substrate-process`](crates/substrate-process) | Запуск программ с окружением системы, открытие ссылок и файлов. |
| terminal | `substrate-terminal-domain`, `-app`, `-pty` | Настоящий псевдотерминал за портом `PtyOpener`, `Utf8Chunker`, установленные оболочки. |
| language-server | `substrate-lsp-domain`, `-app`, `-toml` | Языки продукта и их серверы по Language Server Protocol (`Client`, запуск через `ServiceLauncher`). |
| debug-adapter | `substrate-dap-domain`, `-app`, `-toml` | Адаптеры отладки продукта по Debug Adapter Protocol. |
| project-model | `substrate-project-domain`, `-app`, `-toml` | `Solution` и `Project` без собственного формата: продукт реализует `SolutionFormat`/`ProjectFormat` и регистрирует их в `Formats`; `ProjectStandard` определяет вид проекта. |
| ide-state | [`substrate-state-json`](crates/substrate-state-json) | JSON-состояние проекта и приложения: чтение не падает, запись атомарна. |
| source-control | `substrate-git-domain`, `-app`, `-gitcli` | Состояние, индекс, фиксации, ветви, remotes, stash и сравнения через `git`. |
| search | `substrate-search-domain`, `-app`, `-ignore` | Поиск и замена в файлах с обходом, учитывающим `.gitignore`. |
| host-ui-contract | [`substrate-host-contract`](crates/substrate-host-contract), [`tauri-plugin/`](tauri-plugin) | Каталог команд и событий, из которого генерируется UI (`cargo run -p substrate-host-contract --all-features --bin substrate-messages`), и Tauri-плагин. |

Переход со старого крейта `substrate-platform`: [docs/migration-waves-9-11.md](docs/migration-waves-9-11.ru.md).

Универсальный `DataInspector` в `ui/src/inspector` отображает значение в JSON-представлении Substrate Data и его описание `ShapeDoc` (`{ root, defs }`) как дерево свойств: структуры, списки, карты, опциональные значения, перечисления и скаляры с типами. Свойства: `shape` (JSON с типизированными ошибками `InspectorError` или `ShapeDescription`), `value`, `readOnly` (по умолчанию true), `onEdit(path, value)` (при разрешённом редактировании, с проверкой по схеме), `diagnostics` (`{ path, message }`, на строках и родительских узлах), `rootName`. Чистая модель `parseShapeDescription` и `buildRows` также экспортируется; действие после изменения определяет хост.

Какие пути хосту можно трогать, решает сам хост, уровнем выше.

### Запуск задачи

```rust
use substrate_run_app::{LogSink, spawn};
use substrate_run_domain::Task;
use substrate_run_process::SystemLauncher;

let sink = LogSink::new();
sink.on_push(|line| println!("{:?} {}", line.level, line.text));

let task = Task::new("cargo").arg("build").cwd("/path/to/project");
let handle = spawn(&SystemLauncher, &task, sink)?;
let exit = handle.wait();
println!("success: {}, code: {:?}", exit.success, exit.code);
```

### Запуск workflow

```toml
# workflow.toml
[workflow.build]
description = "Release-сборка"
steps = [{ run = "cargo", args = ["build", "--release"] }]

[workflow.ci]
steps = [
    { run = "cargo", args = ["fmt", "--check"] },
    { workflow = "build" },
    { run = "cargo", args = ["test"], env = { RUST_LOG = "${log}" } },
]
```

```rust
use std::collections::HashMap;
use std::sync::Arc;
use substrate_run_app::LogSink;
use substrate_run_app::workflow::{Request, run};
use substrate_run_process::SystemLauncher;
use substrate_run_toml::parse_workflow;

let file = parse_workflow(&std::fs::read_to_string("workflow.toml")?)?;
let vars = HashMap::from([("log".to_string(), "debug".to_string())]);
let request = Request { file, name: "ci".to_string(), vars, cwd: ".".into() };
let result = run(Arc::new(SystemLauncher), request, LogSink::new()).wait();
assert!(result.is_success());
```

## ⚛️ UI-пакет

Поставляется исходниками: `main` и `types` указывают на `src/index.tsx`, а
компилирует его сборщик хоста. Peer-зависимость: React 19.

### 🪟 Оболочка с докингом
`PlatformShell` со своим движком докинга (без сторонних библиотек):
центральная зона с вкладками, панели слева, справа и снизу, которые
автоматически скрываются или закрепляются, перетаскивание между краями и
центром, плавающие панели, размеры для каждой панели, места под меню и
строку состояния. С `persistKey` раскладка сохраняется через `StateStore`
(по умолчанию `localStorage`, либо хранилище хоста, например файл на каждый
проект). Через `useShell()` любая панель может показать, скрыть или
активировать другие.

```tsx
import { PlatformShell, ThemeProvider, StatusBar } from "substrate-platform-ui";

<ThemeProvider>
  <PlatformShell
    main={{ id: "editor", title: "Editor", component: EditorArea }}
    toolWindows={{
      left: [{ id: "files", title: "Files", component: FilesPanel }],
      bottom: [{ id: "output", title: "Output", component: OutputArea }],
    }}
    defaultPinned={{ left: "files" }}
    persistKey="my-app"
    statusBar={<StatusBar /* ... */ />}
  />
</ThemeProvider>
```

### ✍️ Редакторы
- `resolveEditor(filename)` выбирает редактор по расширению: текстовый и
  кодовый на CodeMirror 6 (поле для точек останова, подсветка языков),
  Markdown с предпросмотром (GFM, KaTeX, Mermaid), таблица для
  `.properties` и просмотр изображений
- Общий механизм языковой поддержки через LSP: семантическая подсветка, автодополнение, документация при наведении, подсказки сигнатур, переход к определению и ссылкам, подсветка вхождений, диагностика, CodeLens встроенные подсказки типов и параметров (inlay hints) и символы документа. Общая панель `DocumentSymbolOutline` принимает путь активного редактора, отображает иерархические или плоские символы сервера и переходит к точному диапазону выделения. Сигнатура, совпадающая с исходным текстом, отображается один раз с выделенным точным именем, остальные описания сервера остаются отдельными. Панель следует за курсором, выделяя ближайшее видимое объявление без повторного запроса LSP и раскрытия свёрнутых ветвей. При изменении текста предыдущая структура остаётся на экране с состоянием обновления, но переход по устаревшим позициям заблокирован. Поиск по именам и сигнатурам работает локально, подсвечивает буквальные совпадения, сохраняет контекст и восстанавливает состояние ветвей при очистке. Редакторы с LSP подсвечивают подтверждённые сервером вхождения символа под курсором или при точном выделении имени, а не случайные совпадения текста. Продукт объявляет свои языковые серверы и поддерживаемые клиентские команды.
- Браузерная регрессия структуры документа: после `npm ci` запустите `npm run test:document-outline` в `ui`. Playwright должен быть доступен через `NODE_PATH`, Chromium установлен. `OUTLINE_SHOTS` задаёт каталог двух скриншотов. Фикстура передаёт явные ответы LSP, не запуская языковой сервер.
- Отдельная категория меток в семантических токенах и автодополнении сохраняет идентичность целей перехода независимо от одноимённых переменных.
- Параметры типов и макросы имеют независимые настраиваемые цвета и значки автодополнения, общие для редактора и документации. Идентификаторы токенов приходят из легенды сервера, а явные метаданные автодополнения сохраняют роли, которых нет в LSP CompletionItemKind.
- F2 или Ctrl+R, Ctrl+R в редакторе запускает переименование через языковой сервер: предварительный просмотр диапазонов, применение или отмена. Открытые редактируемые буферы сохраняют несохранённое состояние; закрытые файлы проекта проверяются повторно через временные LSP-снимки и обновляются защищённой пакетной заменой. Создание, удаление и перемещение файлов отклоняются целиком. В дереве файлов отдельное действие переименования (F2 или медленный второй щелчок по имени). Продукт может зарегистрировать закрепляемое окно Rename Preview и RenameHost: тот же план, группировка изменений, сравнение в две колонки в широком окне, навигация и закрепление без портала.
- `DiffEditor` для сравнения двух версий
- Окна системы управления версиями (`GitHost`) и поиска с заменой в файлах
  (`FindHost`, `FindInFilesWindow`, `FindResultsPanel`) поверх `git` и `search` плагина
- `WorkspaceProvider`: открытые папки и то, что происходит при закрытии окна

### 🧩 Виджеты
| Группа | Виджеты |
|---|---|
| Каркас | `MenuBar`, `Toolbar`, `RunBar`, `StatusBar`, `Tab`, `WindowControls`, `FloatingWindow`, `SplitPane` |
| Данные | `Tree`, `FileTree` + `useDirectoryTree`, `DataGrid`, `PropertyGrid`, `ComponentList`, поля форм (`FormPage`, `CommitTextField`, `SelectField`...) |
| Вывод | `OutputPanel`, `TerminalPanel` (xterm.js на настоящем PTY), `SearchResults`, `HighlightedText`, `SymbolIcon` |
| Взаимодействие | `Dialog` (`showDialog`, `confirmDialog`, `promptDialog`), `notify`, `QuickPick`, `SearchField`, `ContextMenu` |
| Дизайн | `DesignSurface` (выделение, маркеры перемещения и изменения размера), `ColorWheel`, `Swatch`, поля выбора цвета |
| Основа | `Button`, `IconButton`, `Label`, `TextField` |

### 🎨 Инфраструктура
- Дизайн-токены в CSS-переменных `--sp-*`, `ThemeProvider` с акцентным
  цветом и схемами редактора, реестр иконок, работа с цветом
- `StateStore` для состояния UI между запусками, выделение, горячие клавиши,
  помощники для drag-and-drop, модель структуры документа (outline)
- Диагностика (проблемы, привязанные к месту в документе), типы файлов,
  история отмены
- Локализация: английский, русский и упрощённый китайский из коробки
- `SettingsWindow` и `ColorPickerWindow` с готовыми страницами настроек
  «Внешний вид», «Редактор» и «Язык и регион»

Вызовы бэкенда передаются колбэками или настраиваемыми именами Tauri-команд
и событий (с разумными значениями по умолчанию), поэтому пакет не
навязывает свой бэкенд.

## 🚀 Подключение

Rust-крейты распространяются через [crates.io](https://crates.io/): подключайте только нужные. UI-пакет поставляется исходным кодом, не через реестр npm.

```toml
# Cargo.toml
[dependencies]
substrate-run-app = "0.1.0"
substrate-workspace-fs = "0.1.1"
```

Клонируйте Substrate рядом с приложением и установите зависимости UI:

```sh
git clone --branch v0.6.0 https://github.com/F000NKKK/Substrate-Platform.git
npm ci --prefix Substrate-Platform/ui
```

```jsonc
// package.json
"dependencies": {
  "substrate-platform-ui": "file:../Substrate-Platform/ui"
}
```

Рабочий пример Rust и подключение UI: [Быстрый старт](docs/quick-start.ru.md).
Изменения языковой поддержки и публикации: [заметки о выпуске 0.5.2](docs/releases/0.5.2.ru.md).

## Кандидат 0.7.0

Выпущенный `v0.6.0` и крейты на crates.io не изменяются. В текущем `master` добавлены единое контекстное меню редактора (ПКМ и Ctrl+.), быстрые действия сервера с SVG-значками, форматирование, сворачивание и иерархия при поддержке сервером, стабильные CodeLens/inlay hints при прокрутке и закрепляемый просмотр структурных правок с окружающими строками. Создание одного нового текстового файла допускается только при согласованной возможности хоста; обычное переименование по-прежнему отклоняет операции с ресурсами. Точные возможности и ограничения: [Языковая поддержка и интеграция](docs/editor-intelligence.ru.md).

См. [заметки о кандидате 0.7.0](docs/releases/0.7.0.ru.md) и [аудит зависимостей](docs/dependency-audit.ru.md).

## 🛠️ Разработка

```sh
cargo fmt --all --check
cargo build --workspace --all-features
cargo test --workspace --all-features
cargo clippy --workspace --all-targets --all-features -- -D warnings
npm --prefix ui ci
npm --prefix ui run typecheck
npm --prefix ui test
```

Версия Rust (1.100) закреплена в `rust-toolchain.toml`.

Главное правило: всё здесь остаётся универсальным. Возможность, которая
нужна только одному продукту, живёт в этом продукте.

## 📄 Лицензия

Двойная лицензия: **AGPL-3.0-only** ([LICENSE](LICENSE)) — бесплатно для
любого использования в рамках AGPL, или **коммерческая лицензия** для
закрытого кода: бесплатно при чистой прибыли до $1 000 в месяц, выше —
плавающие отчисления. Подробности в
[COMMERCIAL-LICENSE.md](COMMERCIAL-LICENSE.md).

---

<div align="center">

**[⬆ Наверх](#top)**

</div>

Последний опубликованный выпуск: [Substrate 0.6.0](docs/releases/0.6.0.ru.md).
