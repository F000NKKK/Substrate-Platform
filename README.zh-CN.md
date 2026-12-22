<div align="center">

<a id="top"></a>

# 🧱 Substrate Platform

### 面向 IDE 风格桌面工具的通用核心

[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](LICENSE)
[![Commercial license](https://img.shields.io/badge/commercial-available-blueviolet.svg)](COMMERCIAL-LICENSE.md)
[![Rust 1.100](https://img.shields.io/badge/Rust-1.100-orange.svg)](rust-toolchain.toml)
[![React 19](https://img.shields.io/badge/React-19-61DAFB.svg)](https://react.dev/)
[![CodeMirror 6](https://img.shields.io/badge/CodeMirror-6-D30707.svg)](https://codemirror.net/)

🇺🇸 [English](README.md) | 🇷🇺 [Русский](README.ru.md) | 🇨🇳 **简体中文**

[概览](#-概览) • [Rust crate](#-rust-crate) • [UI 软件包](#-ui-软件包) • [快速开始](#-快速开始) • [开发](#-开发) • [许可证](#-许可证)

</div>

---

## 📖 概览

**Substrate Platform** 是具有 IDE 外观和交互方式的桌面应用的共享基础。平台不依赖任何具体产品，类似 IntelliJ Platform 与 IntelliJ IDEA、PyCharm 或 Rider 的关系：同一个核心，可以构建多个产品。

| 部分 | 位置 | 功能 |
|---|---|---|
| 🦀 **Rust crates** `substrate-*` | [`crates/`](crates) | 进程和工作流执行、日志、PTY 终端、文件系统、项目与解决方案模型、语言服务器、调试适配器、版本控制和搜索。不包含 UI。 |
| ⚛️ **UI 软件包** `substrate-platform-ui` | [`ui/`](ui) | React 停靠式窗口、编辑器、控件、对话框、设置、主题及国际化。不包含专有后端。 |

产品自行提供领域逻辑、文件格式、项目标准、工作流模板和命令。Substrate 仅提供 IDE 普遍需要的机制。

[Yog-IDLE](https://github.com/F000NKKK/Yog-IDLE) 是第一个基于它构建的产品，使用 Tauri 和平台的两个部分。

<p align="center"><img src="docs/images/shell.zh-CN.png" alt="Yog IDLE：并排显示可视化设计器与 XML 编辑器、项目资源管理器、停靠工具窗口及状态栏" width="900"></p>

```mermaid
flowchart LR
    subgraph product["你的产品"]
        ui["React UI<br/>领域编辑器与面板"]
        be["后端命令<br/>例如 Tauri"]
    end
    subgraph sp["Substrate Platform"]
        spui["substrate-platform-ui<br/>窗口 · 编辑器 · 控件"]
        sprs["substrate-* crates<br/>terminal · fs · project · state"]
    end
    ui --> spui
    be --> sprs
    ui <-- "invoke / 事件" --> be
```

## 🦀 Rust Crate

Rust 部分位于 [`crates/`](crates)，按上下文与层（domain、app、adapter）分组。架构约束见 [`CraftBook.toml`](CraftBook.toml)，上下文术语见 [`docs/context-map.md`](docs/context-map.zh-CN.md)。没有统一的 facade crate，产品只依赖所需模块。Tauri 插件 [`tauri-plugin-substrate`](tauri-plugin) 通过 Cargo features（`dap`、`fs`、`git`、`lsp`、`search`、`state`、`terminal`）将它们连接到命令。语言服务器和调试适配器由产品通过 `Options::languages` 和 `Options::adapters` 声明。

| 上下文 | Crates | 功能 |
|---|---|---|
| shared kernel | [`substrate-message`](crates/substrate-message)、[`substrate-lock`](crates/substrate-lock)、[`substrate-framing`](crates/substrate-framing) | `Message` 可翻译模板和 `messages!` 宏；不会因 panic 中毒的 `Locked`/`ReadWrite`；Content-Length 消息分帧。 |
| workspace | `substrate-workspace-domain`、`-app`、`-fs` | 管理、修改、监视用户打开的文件夹；拒绝访问范围外的路径；`TextViews` 将产品二进制格式读为文本。端口为 `PathResolver`。 |
| run | `substrate-run-domain`、`-app`、`-process`、`-toml` | 将任务输出逐行送入 `LogSink`；有序、嵌套工作流和变量替换；`ProcessLauncher`、`ServiceLauncher` 端口及终止整个进程树的 `SystemLauncher`。 |
| installer | `substrate-installer-domain`、`-app`、`-http`、`-data`、`-process`、`-archive`、`-fs` | 类似 Visual Studio Installer 的安装引擎：产品、工作负载、组件、来源、版本、选择、计划、兼容性及执行。HTTP、归档、文件系统、进程和 Substrate Data 适配器已实现。见 [安装器文档](docs/installer.zh-CN.md)。 |
| process | [`substrate-process`](crates/substrate-process) | 使用系统环境启动程序、打开链接和文件。 |
| terminal | `substrate-terminal-domain`、`-app`、`-pty` | `PtyOpener` 端口、真实伪终端、`Utf8Chunker`、已安装的 shell。 |
| language-server | `substrate-lsp-domain`、`-app`、`-toml` | 通过 LSP 与产品的语言服务器通信；`Client` 通过 `ServiceLauncher` 启动服务。 |
| debug-adapter | `substrate-dap-domain`、`-app`、`-toml` | 通过 DAP 与产品的调试适配器通信。 |
| project-model | `substrate-project-domain`、`-app`、`-toml` | `Solution` 和 `Project` 不限定文件格式；产品实现并注册 `SolutionFormat`/`ProjectFormat`，由 `ProjectStandard` 定义项目类型。 |
| ide-state | [`substrate-state-json`](crates/substrate-state-json) | 项目和应用 JSON 状态，容错读取及原子写入。 |
| source-control | `substrate-git-domain`、`-app`、`-gitcli` | 通过 Git 可执行文件管理状态、暂存、提交、分支、远程仓库、储藏及差异。 |
| search | `substrate-search-domain`、`-app`、`-ignore` | 遵循 `.gitignore` 的文件查找及替换。 |
| host-ui-contract | [`substrate-host-contract`](crates/substrate-host-contract)、[`tauri-plugin/`](tauri-plugin) | 生成 UI 的命令和事件目录（`cargo run -p substrate-host-contract --all-features --bin substrate-messages`）以及 Tauri 插件。 |

旧 `substrate-platform` crate 的迁移说明见 [迁移指南](docs/migration-waves-9-11.zh-CN.md)。

`ui/src/inspector` 中的 `DataInspector` 将 Substrate Data 的 JSON 值及其 `ShapeDoc`（`{ root, defs }`）呈现为属性树，支持结构体、列表、映射、可选值、枚举及带类型的标量。属性包括 `shape`（JSON，解析错误为 `InspectorError`，或 `ShapeDescription`）、`value`、`readOnly`（默认 true）、`onEdit(path, value)`（可编辑时调用，依据形状验证值）、`diagnostics`（`{ path, message }`，显示在行及祖先节点）和 `rootName`。同时导出纯模型 `parseShapeDescription` 和 `buildRows`。宿主决定如何处理编辑，以及允许访问哪些路径。

### 执行任务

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

### 执行工作流

```toml
# workflow.toml
[workflow.build]
description = "Build in release mode"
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

## ⚛️ UI 软件包

以源代码形式提供：`main` 和 `types` 指向 `src/index.tsx`，由宿主的构建工具编译。Peer dependency 为 React 19。

### 🪟 停靠式窗口

`PlatformShell` 自带停靠引擎：中心选项卡，左、右、底部工具窗口的自动隐藏及固定，面板拖放、浮动、独立尺寸、菜单及状态栏。设置 `persistKey` 后，布局通过 `StateStore` 保存（默认 `localStorage`，也可由宿主提供）。任何面板都可以通过 `useShell()` 显示、隐藏或激活其他面板。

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

### ✍️ 编辑器

- `resolveEditor(filename)` 按扩展名选择 CodeMirror 6 文本和代码编辑器（断点栏、语言高亮）、Markdown 预览（GFM、KaTeX、Mermaid）、`.properties` 表格及图像查看器。
- 基于 LSP 的共享语言智能：语义标记、补全、悬停文档、签名帮助、定义及引用跳转、文档内高亮、诊断、CodeLens 、内联提示（inlay hints）和文档符号。共享的 `DocumentSymbolOutline` 接收当前编辑器路径，显示服务器返回的层级或平面符号，并跳转到准确的选区。 与源文本匹配的签名只显示一次，并突出准确选中的名称；其他服务器描述保持独立。 大纲随编辑器光标定位到最内层可见声明，不会重复请求符号或自动展开折叠分支。 编辑期间保留上一次大纲并标记为正在更新，但禁止跳转到过期位置。 筛选可在本地搜索名称及签名，高亮字面匹配，保留祖先上下文，并在清除时恢复原来的展开状态。LSP 编辑器仅高亮服务器确认的光标位置或精确选中标识符的符号引用，而非无关的文本匹配。产品声明语言服务器及支持的客户端命令。
- 文档大纲浏览器回归测试：在 `ui` 目录执行 `npm ci` 后运行 `npm run test:document-outline`。通过 `NODE_PATH` 提供 Playwright 并安装 Chromium。设置 `OUTLINE_SHOTS` 可保存两种窗口尺寸的截图。夹具提供明确的 LSP 响应，不启动语言服务器。
- 独立的标签语义标记和补全类别可区分跳转目标与同名变量。
- 类型参数和宏拥有独立可配置的主题颜色和补全图标，并在编辑器与文档提示中共享。标记身份来自服务器图例，显式补全元数据保留 LSP CompletionItemKind 缺少的角色。
- 在编辑器中按 F2 或 Ctrl+R、Ctrl+R，由语言服务器重命名符号：预览受影响的文本范围、应用或取消。已打开的可编辑缓冲区保留未保存状态；通过临时 LSP 快照重新验证未打开的项目文件，并进行受保护的批量替换。创建、删除和移动文件操作会被整体拒绝，而非部分执行。文件树支持独立的可选重命名操作（F2 或缓慢的第二次名称单击）。 产品可以注册可停靠的 Rename Preview 工具窗口和 RenameHost；复用同一编辑计划，支持分组、宽窗口并排差异、导航及固定，无需门户弹窗。
- 并排比较的 `DiffEditor`。
- 版本控制 `GitHost`、文件查找替换 `FindHost`、`FindInFilesWindow`、`FindResultsPanel`，基于插件的 `git` 与 `search`。
- `WorkspaceProvider` 管理打开的文件夹和窗口关闭行为。

### 🧩 控件

| 类别 | 控件 |
|---|---|
| 窗口框架 | `MenuBar`、`Toolbar`、`RunBar`、`StatusBar`、`Tab`、`WindowControls`、`FloatingWindow`、`SplitPane` |
| 数据 | `Tree`、`FileTree` + `useDirectoryTree`、`DataGrid`、`PropertyGrid`、`ComponentList`、表单字段（`FormPage`、`CommitTextField`、`SelectField` 等） |
| 输出 | `OutputPanel`、`TerminalPanel`（xterm.js 与真实 PTY）、`SearchResults`、`HighlightedText`、`SymbolIcon` |
| 交互 | `Dialog`（`showDialog`、`confirmDialog`、`promptDialog`）、`notify`、`QuickPick`、`SearchField`、`ContextMenu` |
| 设计 | `DesignSurface`（选择、移动及调整大小）、`ColorWheel`、`Swatch`、颜色字段 |
| 基础 | `Button`、`IconButton`、`Label`、`TextField` |

### 🎨 基础设施

- `--sp-*` CSS 设计令牌、`ThemeProvider` 主题颜色和编辑器配色方案、图标注册表及颜色工具。
- 跨重启保存界面状态的 `StateStore`、选择和快捷键、拖放工具、文档大纲模型。
- 文档诊断、文件类型及撤销历史记录。
- 内置英语、俄语和简体中文。
- `SettingsWindow`、`ColorPickerWindow`，预置外观、编辑器、语言和区域设置。

后端调用通过回调或可配置的 Tauri 命令和事件名称传入，UI 不绑定特定后端。

## 🚀 快速开始

Rust crates 通过 [crates.io](https://crates.io/) 发布，只需选择所需的 crates。UI 软件包以私有源代码形式提供，不发布到 npm registry。

```toml
# Cargo.toml
[dependencies]
substrate-run-app = "0.1.0"
substrate-workspace-fs = "0.1.1"
```

将 Substrate 克隆到应用旁边并安装 UI 依赖：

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

可运行的 Rust 示例和 UI 设置见 [快速入门](docs/quick-start.zh-CN.md)，语言智能及发布变更见 [0.5.2 发布说明](docs/releases/0.5.2.zh-CN.md)。

## 0.7.0 候选版

已发布的 `v0.6.0` 和 crates.io crate 保持不变。当前 `master` 新增统一编辑器上下文菜单（右键及 Ctrl+.）、带 SVG 分类图标的服务器 Quick Actions、服务器声明支持时的格式化、折叠及层级、滚动时稳定的 CodeLens/内联提示，以及带完整上下文行的可停靠结构编辑预览。仅在宿主协商能力后支持创建一个新文本文件；普通重命名仍拒绝资源操作。具体支持范围及限制见[编辑器智能与宿主集成](docs/editor-intelligence.zh-CN.md)。

参见 [0.7.0 候选发布说明](docs/releases/0.7.0.zh-CN.md)与[依赖审查](docs/dependency-audit.zh-CN.md)。

## 🛠️ 开发

```sh
cargo fmt --all --check
cargo build --workspace --all-features
cargo test --workspace --all-features
cargo clippy --workspace --all-targets --all-features -- -D warnings
npm --prefix ui ci
npm --prefix ui run typecheck
npm --prefix ui test
```

Rust 1.100 工具链由 `rust-toolchain.toml` 固定。

贡献规则：平台始终保持通用，只有某一产品需要的功能应放在该产品中。

## 📄 许可证

双重许可：遵循 [AGPL-3.0-only](LICENSE) 的使用免费；闭源用途可使用 [商业许可证](COMMERCIAL-LICENSE.md)，净利润低于每月 1,000 美元时免费，超过后按分级费率收费。

---

<div align="center">

**[⬆ 返回顶部](#top)**

</div>

最新已发布版本为 [Substrate 0.6.0](docs/releases/0.6.0.zh-CN.md)。
