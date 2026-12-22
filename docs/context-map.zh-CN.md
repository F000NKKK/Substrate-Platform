# 上下文图

[English](context-map.md) | [Русский](context-map.ru.md) | 简体中文

Substrate Platform 的限界上下文与关系（[Craftbook §7.2](https://github.com/F000NKKK/craftbook/blob/main/rust/07-architecture-ddd.md#72-bounded-contexts-and-the-context-map)）。术语参见[词汇表](glossary.zh-CN.md)。

## 当前架构

原有 `substrate-platform` facade 已拆分为各上下文的领域层、应用层及适配器 crates。项目模型及 IDE 状态也是独立 crates。安装器已包含 HTTP、Substrate Data、进程、归档及文件系统适配器。`tauri-plugin-substrate` 是 Tauri 组合根；React 与 egui 是独立的表示适配器。

## 上下文

| 上下文 | 实现 | 职责与边界 |
|---|---|---|
| message | `substrate-message` | 可翻译用户消息的共享核心。 |
| workspace | `substrate-workspace-domain`、`-app`、`-fs` | 打开的目录及操作、产品格式的文本视图；PathResolver 端口与磁盘适配器。 |
| source-control | `substrate-git-domain`、`-app`、`-gitcli` | 通过 Git 可执行文件操作；gitcli 将 porcelain 输出转换为类型。 |
| search | `substrate-search-domain`、`-app`、`-ignore` | 文件查找及替换，遵循 .gitignore 遍历。 |
| run | `substrate-run-domain`、`-app`、`-process`、`-toml` | 带日志的任务及工作流；ProcessLauncher、系统及 TOML 适配器。 |
| terminal | `substrate-terminal-domain`、`-app`、`-pty` | 通过 PtyOpener 管理 PTY 会话及已安装的 shell。 |
| language-server | `substrate-lsp-domain`、`-app`、`-toml` | 产品语言及服务器、LSP；TOML 配置、ServiceLauncher 启动。 |
| graphics primitives | `ui/src/infra/graphics.ts` | canvas 后备缓冲区尺寸和内容矩形适配；特定绘制、播放及时间轴属于应用。 |
| editor intelligence | `ui/src/lsp` | 统一补全、文档、语义高亮、导航、引用及 CodeLens；LanguageIntelligenceProvider 接入分析器，服务器声明语义 legend 和支持的命令，无语言专有弹窗。 |
| debug-adapter | `substrate-dap-domain`、`-app`、`-toml` | 产品 DAP 适配器，TOML 和 ServiceLauncher。 |
| project-model | `substrate-project-domain`、`-app`、`-toml` | 解决方案及项目；产品通过端口实现格式，TOML 读取标准。 |
| ide-state | `substrate-state-json` | JSON 持久化；产品拥有状态结构。 |
| installer | `substrate-installer-domain`、`-app`、`-http`、`-data`、`-process`、`-archive`、`-fs` | 目录、版本、选择、计划、兼容性及库存；app 定义端口，infra 实现。参见[安装器指南](installer.zh-CN.md)。 |
| process | `substrate-process` | 使用系统环境启动程序并打开链接和文件。 |
| design-system presentation | `ui/src/infra/tokens`、React、`substrate-ui-native` | 共享设计令牌；React/egui 独立适配，工作流属于产品。 |
| host-ui-contract | `substrate-host-contract`、`tauri-plugin-substrate` | 命令和事件目录、TypeScript 生成器及接口插件。 |

`substrate-lock`（Locked/ReadWrite）和 `substrate-framing`（Content-Length）是公共基础组件。

## 关系

| 来源 | 目标 | 类型 | 原因 |
|---|---|---|---|
| search | workspace | 客户–供应方 | 通过 TextViews 读取。 |
| source-control | workspace | 客户–供应方 | Diff 通过 TextViews 读取。 |
| source-control、run、terminal | process | 客户–供应方 | 程序使用系统环境。 |
| language-server、debug-adapter | run | 客户–供应方 | LogSink 及进程组终止。 |
| language-server、debug-adapter | process | 客户–供应方 | 使用系统环境启动。 |
| host-ui-contract | message | 发布语言 | 生成 UI 翻译模板。 |
| 每个上下文 | message | 共享核心 | 用户消息。 |

`tauri-plugin-substrate` 是组合根，连接所有上下文。

## 规则

- 平台不包含产品专属格式或逻辑。产品实现 SolutionFormat/ProjectFormat 和 TextView。
- Tauri 契约和对应 UI 必须同时修改，包括命令名称、参数、事件和载荷。

0.7 的 editor intelligence 上下文也负责协商导航、代码操作、提示缓存和预览显示。workspace 负责受保护的替换及独占创建；宿主契约先协商资源编辑支持。参见[编辑器智能](editor-intelligence.zh-CN.md)。
