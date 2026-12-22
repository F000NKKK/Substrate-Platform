# 词汇表

[English](glossary.md) | [Русский](glossary.ru.md) | 简体中文

Substrate Platform 限界上下文的统一术语（[Craftbook §7.1](https://github.com/F000NKKK/craftbook/blob/main/rust/07-architecture-ddd.md#71-ubiquitous-language)）。API 术语保留英语以对应代码。参见[上下文图](context-map.zh-CN.md)。

## 消息（共享核心）

| API 术语 | 含义 | 代码 |
|---|---|---|
| Message | 用户文本：带 {name} 占位符及其值的英语模板；模板为翻译目录键。 | `substrate_message::Message` |
| Template | 在模块的 messages! 中声明一次的英语文本。 | `messages!`, `*::messages::*` |
| Verbatim | 不由平台翻译的文本，例如工具本身的输出。 | `Message::verbatim` |
| Error | 各上下文的类型化错误枚举；在接口处转换为 Message。 | `substrate_git_domain::GitError`, `substrate_search_domain::SearchError`, `substrate_lsp_domain::LspError`, `substrate_dap_domain::DapError`, `substrate_workspace_fs::FsError`, `substrate_state_json::StateError`, `substrate_process::ProcessError`, `substrate_project_domain::ProjectError`, `substrate_workspace_domain::WorkspaceError`, `substrate_terminal_domain::TerminalError`, `substrate_run_toml::FileError` |

## 工作区

| API 术语 | 含义 | 代码 |
|---|---|---|
| Workspace | IDE 可访问的已打开项目目录和所选文件。 | `substrate_workspace_app::Workspace` |
| Roots | 某一时刻的工作区目录快照，可供另一线程检查路径。 | `substrate_workspace_domain::Roots` |
| Current project | 当前显示的项目；新终端在其中启动。 | `Workspace::current` |
| Directory entry | 目录某一级中的一个文件或子目录。 | `substrate_workspace_domain::DirectoryEntry` |
| Entry kind | 文件或目录。 | `substrate_workspace_domain::EntryKind` |
| Directory watcher | 监视指定目录并批量报告变更路径。 | `substrate_workspace_fs::DirectoryWatcher` |
| Quiet period | 一批变更发送前需要的静默时间。 | `substrate_workspace_fs::DEFAULT_QUIET` |
| Text view | 将产品的二进制格式读为文本并从文本写回。 | `substrate_workspace_domain::TextView` |
| Text views | 按扩展名注册的 TextView 集合，在启动时构建并交给文本读取方。 | `substrate_workspace_domain::TextViews` |

## 版本控制

| API 术语 | 含义 | 代码 |
|---|---|---|
| Repository status | Git Changes 的仓库状态：分支、head、upstream、变更与操作。 | `substrate_git_domain::status::RepoStatus`, `WorkingTree::status` |
| File change | 一个变更文件：路径、原路径和变更类型。 | `substrate_git_domain::status::FileChange` |
| Change kind | 修改、新增、删除、重命名、复制、类型变更、未跟踪、冲突。 | `substrate_git_domain::status::ChangeKind` |
| Operation | 等待完成或中止的 merge、rebase、cherry-pick、revert。 | `substrate_git_domain::status::Operation` |
| Discard | 撤销变更至暂存区或最后一次提交。 | `substrate_git_app::changes::discard` |
| Commit mode, scope | 新提交或 amend；暂存变更或全部变更。 | `substrate_git_domain::commits::{CommitMode, CommitScope}` |
| Resolution | 继续或中止进行中的操作。 | `substrate_git_domain::remotes::Resolution`, `substrate_git_app::syncing::resolve` |
| Remote operation | Fetch、pull、push、sync。 | `substrate_git_domain::remotes::RemoteOperation`, `substrate_git_app::syncing::synchronize` |
| Integration | 将分支合入当前分支，或在其上 rebase。 | `substrate_git_domain::remotes::Integration` |
| Branch | 本地或远程跟踪分支及其跟踪状态。 | `substrate_git_domain::branches::Branch` |
| Branch source, checkout, delete mode | 切换至本地或远程分支，是否检出新分支，以及仅删除已合并分支或强制删除。 | `substrate_git_domain::branches::{BranchSource, BranchCheckout, DeleteMode}` |
| Commit | 历史页中的一次提交。 | `substrate_git_domain::commits::Commit` |
| Stash entry | 储藏列表中的一项。 | `substrate_git_domain::stashes::StashEntry` |
| Diff side | 差异的一侧：修订、暂存区或工作树。 | `substrate_git_domain::diffs::DiffSide` |
| Diff texts | 文件差异两侧的文本。 | `substrate_git_domain::diffs::DiffTexts` |
| Output | 长时间运行任务的输出行，显示在 Output 窗口。 | `substrate_git_app::Output` |
| Write lock | 每个宿主的写锁防止写操作竞争 index.lock。 | `substrate_git_app::WriteLock` |

## 搜索

| API 术语 | 含义 | 代码 |
|---|---|---|
| Search query | 模式、大小写、整词、语法、文件掩码及生成代码；使用枚举而非标志。 | `substrate_search_domain::query::SearchQuery` |
| Matcher | 已编译的搜索查询。 | `substrate_search_domain::pattern::Matcher` |
| Replacement mode | 按字面替换或展开 $1。 | `substrate_search_domain::pattern::ReplacementMode` |
| Decoding | 搜索时替换无效 UTF-8，替换操作时拒绝。 | `substrate_search_app::ports::Decoding` |
| Walk entry | 项目遍历保留的文件或目录。 | `substrate_search_domain::project::WalkEntry` |
| Find, replace | 在文件中查找和替换。 | `substrate_search_app::{find, replace}` |
| File mask | 搜索文件范围：*.rs;*.toml、!*.lock。 | `substrate_search_domain::pattern::FileMask` |
| Layout | 遍历排除项和生成代码位置。 | `substrate_search_domain::project::Layout` |
| Scope | 打开的文档或整个项目。 | `substrate_search_domain::project::Scope` |
| Open document | 用来代替磁盘文件进行搜索的编辑器缓冲区。 | `substrate_search_domain::project::OpenDocument` |
| Line hit | 查找结果中的一个匹配行。 | `substrate_search_domain::results::LineHit` |
| Find summary | 单次搜索的统计。 | `substrate_search_domain::results::FindSummary` |
| Replace summary | 全部替换造成的变更。 | `substrate_search_domain::results::ReplaceSummary` |

## 运行

| API 术语 | 含义 | 代码 |
|---|---|---|
| Task | 一次外部命令，输出流式写入日志。 | `substrate_run_domain::Task` |
| Task exit | 任务的退出结果。 | `substrate_run_domain::TaskExit` |
| Workflow | 按顺序运行的命名步骤，首个错误即停止。 | `substrate_run_app::workflow::run`, `substrate_run_app::workflow::Handle` |
| Workflow file | 含命名 workflow 和步骤定义的 workflow.toml。 | `substrate_run_domain::workflow::File`, `substrate_run_domain::workflow::Definition` |
| Step | 运行命令或嵌套工作流。 | `substrate_run_domain::workflow::Step` |
| Outcome | 工作流结果：成功、失败、取消。 | `substrate_run_domain::workflow::Outcome` |
| Log sink | 各模块可追加行的日志。 | `substrate_run_app::LogSink` |
| Log line, level | 日志行及严重级别 info、warn、error。 | `substrate_run_domain::LogLine`, `substrate_run_domain::Level` |

## 终端

| API 术语 | 含义 | 代码 |
|---|---|---|
| Pty session | 运行于真实操作系统伪终端的 shell。 | `substrate_terminal_app::ports::Session` |
| Terminal size | 终端的行数及列数。 | `substrate_terminal_domain::TerminalSize` |
| Shell | 终端可启动的一种已安装 shell。 | `substrate_terminal_domain::Shell` |
| UTF-8 chunker | 将任意分块的字节转换为完整 UTF-8 字符。 | `substrate_terminal_domain::Utf8Chunker` |

## 语言服务器

| API 术语 | 含义 | 代码 |
|---|---|---|
| Language | 属于语言的文件及可选服务器。 | `substrate_lsp_domain::Language` |
| Languages | 来自 TOML 目录的产品语言。 | `substrate_lsp_domain::Languages` |
| Server definition | 语言服务器的启动方式。 | `substrate_lsp_domain::ServerDefinition` |
| Client | 与一个运行中语言服务器的连接。 | `substrate_lsp_app::Client` |
| Notification | 服务器无需请求主动发送的通知。 | `substrate_lsp_domain::Notification` |

## 调试适配器

| API 术语 | 含义 | 代码 |
|---|---|---|
| Adapter | 产品调试适配器：支持语言和启动方式。 | `substrate_dap_domain::Adapter` |
| Adapters | 来自 TOML 的产品调试适配器列表。 | `substrate_dap_domain::Adapters` |
| Adapter definition | 调试适配器启动方式及 launch 默认参数。 | `substrate_dap_domain::AdapterDefinition` |
| Client | 与运行中调试适配器的连接。 | `substrate_dap_app::Client` |
| Command | 给适配器的请求：launch、stackTrace 等。 | `substrate_dap_domain::Command` |
| Event | 适配器主动发送的事件。 | `substrate_dap_domain::Event` |
| Seq | 消息序列号；响应以其标识请求。 | `substrate_dap_domain::Seq` |
| Debuggee | 被调试程序；disconnect 终止或保留其运行状态。 | `substrate_dap_domain::Debuggee` |

## 项目模型

| API 术语 | 含义 | 代码 |
|---|---|---|
| Solution | 项目及共同构建的方式。 | `substrate_project_domain::Solution` |
| Project | 项目文件描述的项目内容。 | `substrate_project_domain::Project` |
| Project entry | 解决方案列表中的项目。 | `substrate_project_domain::ProjectEntry` |
| Solution folder | 解决方案树中的虚拟目录，不对应磁盘目录。 | `substrate_project_domain::SolutionFolder` |
| Configuration | 平台的构建配置，例如 Debug / Any CPU。 | `substrate_project_domain::Configuration` |
| Section | 格式在模型之外保留的有序设置。 | `substrate_project_domain::Section` |
| Format | 解决方案或项目文件的读写方式，由产品定义。 | `substrate_project_app::ports::SolutionFormat`, `substrate_project_app::ports::ProjectFormat` |
| Project standard | 通过标记文件识别的项目类型。 | `substrate_project_domain::ProjectStandard` |

## 安装器

| API 术语 | 含义 | 代码 |
|---|---|---|
| Catalog | 目录验证 ID 唯一性、引用和需求循环；适配器填充 CatalogParts。 | `substrate_installer_domain::channel::{Catalog, CatalogParts, CatalogError}` |
| Product | 整体安装的产品，含启动程序及工作负载。 | `substrate_installer_domain::channel::Product` |
| Installer entry | 安装器自身在其渠道中的条目，优先更新。 | `substrate_installer_domain::channel::Installer` |
| Workload | 由必需、推荐和可选组件组成的命名集合。 | `substrate_installer_domain::channel::Workload` |
| Component | 一个可安装部件，含分组、需求及来源。 | `substrate_installer_domain::channel::Component` |
| Group | 单独组件的分组标题。 | `substrate_installer_domain::channel::Group` |
| Item | 目录 ID 对应的组件、产品或安装器项。 | `substrate_installer_domain::channel::Item`, `substrate_installer_domain::ids::ItemId` |
| Source | 来源及安装方式：GitHub release、git tag、crates.io、rustup toolchain 或 targets；non_exhaustive 枚举。 | `substrate_installer_domain::sources::Source` |
| System package | 宿主库满足时选用的系统包，代替捆绑版本。 | `substrate_installer_domain::sources::SystemPackage` |
| Release | 一个来源的已发布版本及资源。 | `substrate_installer_domain::releases::{Release, Asset, Sha256}` |
| Platform tag | 操作系统与架构，例如 linux-x86_64。 | `substrate_installer_domain::platforms::PlatformTag` |
| Host | 计划目标机器及其平台、系统库。 | `substrate_installer_domain::platforms::Host` |
| Version | 宽容比较的版本：补全缺项、移除前导 v；非 semver 按文本排序且低于 semver。 | `substrate_installer_domain::versions::Version` |
| Version requirement | 采用 semver 语法的版本条件。 | `substrate_installer_domain::versions::VersionRequirement` |
| Selection | Modify 选择：工作负载、取消的推荐项、选中的可选项及单独组件。 | `substrate_installer_domain::choice::Selection` |
| Why | 组件被选中的原因，决定是否允许取消勾选。 | `substrate_installer_domain::choice::Why` |
| Change | 计划的单个操作：安装、更新或移除。 | `substrate_installer_domain::changes::Change` |
| Plan | 带依赖顺序及每项所选版本的变更集合。 | `substrate_installer_domain::planning::Plan` |
| Mode | 边下载边安装，或下载全部后安装。 | `substrate_installer_domain::planning::Mode` |
| Managed, system | 安装器可更新及删除 managed 组件；系统组件仅检测并保留。 | `substrate_installer_domain::inventory::{Origin, Found}` |
| Installed record | 项目、版本及路径记录；集合整体读写。 | `substrate_installer_domain::inventory::{Installed, InstalledSet}` |
| Needs, conflict | 版本对其他组件的要求及未满足的要求。 | `substrate_installer_domain::compat::{Needs, Conflict, check}` |
| Manifest | 声明发布需求的资源文件，名称由目录指定。 | `substrate_installer_domain::channel::Catalog::manifest` |
| Installer event | 用于显示进度的计划事件及结束结果。 | `substrate_installer_domain::events::{Event, Outcome}` |
| Available | 宿主可安装的每项最新版本及失败来源。 | `substrate_installer_app::listing::Available` |
| Situation | 用于生成计划的已安装及已发布状态。 | `substrate_installer_app::plans::Situation` |
| Installer (use case) | 通过适配器将计划应用到目录及宿主。 | `substrate_installer_app::installing::Installer` |
| Cancel token | 从另一线程暂停、恢复及取消操作。 | `substrate_installer_app::control::CancelToken` |
| Installer ports | 外部操作：列出版本、下载、解压、记录、运行工具、规划和移动文件、安装及检测系统。 | `substrate_installer_app::ports::*` |

## IDE 状态

| API 术语 | 含义 | 代码 |
|---|---|---|
| Workspace state | 产品项目私有目录中的持久化状态。 | `substrate_state_json::WORKSPACE_FILE` |
| App state | 应用在项目之外保存的状态。 | `substrate_state_json::APP_STATE_FILE` |
| Private folder | 项目中不纳入版本控制的产品本机目录。 | `substrate_state_json::private_dir` |

## 宿主

| API 术语 | 含义 | 代码 |
|---|---|---|
| Host environment | 启动程序的系统环境，移除 AppImage 变量。 | `substrate_process::host_environment` |
| Command domain | 插件中的宿主命令分组。 | `commands::Domain` |
| Event | 宿主按名称发送给 UI 的消息。 | `events` |
| Port | app crate 声明、适配器实现的 trait。 | `substrate_git_app::ports::{WorkingTree, History, Diffs, Branches, Stashes, Remotes, Settings}` |
| Adapter | 通过外部工具实现端口的基础设施 crate。 | `substrate_git_gitcli::GitCli` |
| DTO | 接口层的 serde 结构，将领域类型映射为传输格式；名称以 Dto 结尾。 | `RepoStatusDto`, `DiscardItemDto` |

## 设计系统表示层

| API 术语 | 含义 | 代码 |
|---|---|---|
| Design token | Web 和原生控件共享的命名视觉值。 | `ui/src/infra/tokens/tokens.css`, `PlatformTheme` |
| Native widget adapter | 用于可移植宿主的 egui 渲染层，不含应用工作流和 WebView。 | `substrate-ui-native` |

## 编辑器智能

| API 术语 | 含义 | 代码 |
|---|---|---|
| Language intelligence provider | 为统一编辑器提供补全、文档及导航；提供方按优先级组合，首选无法回答时可使用下一个。 | `LanguageIntelligenceProvider`, `languageIntelligence` |
| Completion documentation | 所选补全项的声明和文档，与列表独立；LSP 服务器可按需解析细节，不改变插入内容。 | `completionDocumentation`, `completionItem/resolve` |
| Parameter Info | 分析器提供调用签名、活动参数范围及文档；随光标更新，可用 Ctrl/Cmd+Shift+Space 打开。 | `signatureHelp`, `textDocument/signatureHelp` |
| Documentation reference | Markdown HTTP(S) 链接或语言适配器明确关联的语法范围。点击打开；示例沿用编辑器配色及制表宽度，长行在原缩进内换行；内联代码使用相同配色并保留已声明链接。 | `documentationReferences`, `documentationCode` |
| Semantic snapshot | 分析器针对精确文档版本提供的角色及范围；编辑器控制样式并丢弃过期结果。 | `TextEditorProps.semanticSnapshot`, `SymbolRange` |
| XML vocabulary | 描述可用子元素、属性、值及可选文档；普通 XML 仍支持闭合标签和标准属性。 | `XmlSchema`, `xmlSchemaLanguage` |
| JSON schema association | 应用为 JSON 编辑器提供 schema；文档不能引发对未知 schema URL 的网络请求。 | `JsonEditorProps.schemas` |
| CodeLens | 声明上方显示的引用计数或操作，局部增加行间距。 | `LspCodeLens`, `codeLensRows` |
| Document highlights | 语言服务器报告的当前文档内引用范围。 | `LspDocumentHighlight`, `documentHighlights` |
| Find references | 查询符号引用并显示服务器结果。 | `findReferences`, `textDocument/references` |
| Client command | 为受支持的通用编辑器操作声明的别名，而非任意命令。 | `substrate_lsp_domain::{ClientCommand, ClientAction}` |
| Quick Actions | 服务器在范围内提供的操作，统一上下文菜单。 | `textDocument/codeAction`, `codeAction/resolve` |
| Preview Changes | 可停靠的原文、建议文本及目标预览，Apply 前不写入。 | `RenamePreviewPanel` |
| Resource creation | 经协商的单个独占文件创建，不覆盖。 | `CreateFile`, `file_create_workspace` |
| Proposed semantic preview | 建议文本的可选语义标记，不改变打开的会话。 | `workspace/semanticTokensPreview` |
