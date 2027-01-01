# 编辑器智能与宿主集成（0.7.0）

[English](editor-intelligence.md) | [Русский](editor-intelligence.ru.md) | 简体中文

本指南适用于 Substrate [0.7.0](releases/0.7.0.zh-CN.md)。匹配 UI 源码及本机插件版本，不要将 UI 0.1.5 与旧宿主混用。

## 接入产品

1. 稳定版本遵循[快速入门](quick-start.zh-CN.md)。开发时选定同一精确的 Substrate 源码提交，构建 UI 与 Rust 插件。UI 以源代码提供，使用本地 `ui` 包及锁定依赖。
2. 启用 `lsp` 与 `fs` feature，注册 `tauri_plugin_substrate::init_with(Options)`。通过可信产品的 `Options::languages` 目录提供语言配置；工作区准备属于产品目录，非不可信项目。为窗口授予相关插件权限。
3. 通过 `IdeHostProvider` 提供已打开的工作区根、稳定文档 ID 与未保存缓冲区；接入匹配的 LSP 宿主和工作区文件命令。产品若公开这些面板，应注册可停靠的预览与层级面板。宿主管理文档、撤销、磁盘更改和语言服务器可执行文件。参见 [Tauri 插件](../tauri-plugin/README.zh-CN.md)、[宿主契约](../crates/substrate-host-contract/README.zh-CN.md)和[语言目录](../crates/substrate-lsp-toml/README.zh-CN.md)。
4. 分析器提供语义与支持的操作；编辑器不猜测语言规则、不伪造操作，也不执行服务器声明的任意命令。可选功能仅在能力协商后启用。

## 编辑能力

| 功能 | 行为 |
|---|---|
| 导航 | 工作区符号、定义、引用、实现、类型定义、调用/类型层级（服务器支持时）；多个目标可选择。 |
| 编辑 | 补全支持 snippet tab stops 及伴随导入；文档/范围格式化、折叠和代码操作依赖服务器能力。 |
| Quick Actions | 右键及 Ctrl+. 打开完整标准上下文菜单，快速操作位于带 SVG 图标的子菜单；不支持的操作禁用。 |
| 动态面板 | 层级、引用、搜索和大纲依据当前文档版本刷新。滚动未修改文本时缓存 CodeLens 与内联提示；过期结果不会修改新版本。 |
| Preview Changes | 可停靠和固定、可滚动，分组显示变更、目标路径、上下文与行号；结构重构与创建文件先预览，Cancel 不改变内容。 |

Rust 和 Yog Script 共享界面，但分析器能力不同：测试的 rust-analyzer 1.100 不声明类型层级或范围格式化；Yog 服务器可声明这些能力。产品不伪造缺少的功能。

在符号的上下文菜单中直接打开调用层级或类型层级。Ctrl+K Ctrl+T 打开调用层级。唯一解析到的根节点会自动展开；方向按钮可在传入/传出调用或基类型/派生类型之间切换，而不改变根节点。双击符号或调用位置可跳转至源代码。

## 审查工作区编辑

普通 F2 重命名仅支持文本编辑。代码操作可以额外请求在现有工作区目录中创建**一个**标准 LSP `CreateFile` 普通文本文件，但宿主和 UI 必须协商相应能力。`Client::initialize_with_features` 接受 `ClientFeatures`，旧版 `initialize` 不声明文件创建。原生 `file_create_workspace` 命令检查工作区及规范父路径，独占创建文件，不覆盖已有路径。

不支持覆盖、ignore-if-exists、资源操作注解、隐式目录、多个创建以及资源删除/移动。验证已打开缓冲区的版本和未打开文件快照；拒绝过期或冲突的编辑，不静默部分应用。每个文件的替换是原子的，不是崩溃原子的多文件事务。

语义预览使用可选通用 `experimental.semanticTokensPreview` 与 `workspace/semanticTokensPreview` 请求处理建议文档文本，不更改会话或磁盘。若服务器不支持，使用词法着色和唯一精确迁移文本的已确认语义角色，不猜测角色。

## 验证集成

- 按 [CI 命令](../CONTRIBUTING.md) 执行工作区测试、严格 Clippy、cargo-deny、UI 类型检查及 Vitest。
- 使用实际分析器验证导航、格式化、折叠与操作；模拟响应的浏览器夹具不等于真实 LSP。
- 使用产品真实服务器测试多文件预览、取消、应用、冲突、过期缓冲区及已有目标文件。
