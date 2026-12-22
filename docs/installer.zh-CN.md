# 安装器

[English](installer.md) | [Русский](installer.ru.md) | 简体中文

`installer` 上下文提供类似 Visual Studio Installer 的可复用核心：产品包含工作负载和组件；从来源获取版本目录，将选择转化为计划，并以进度、暂停和取消机制执行计划。标识符、平台、版本、来源、错误和事件均为类型化数据。

## Crates

| Crate | 层 | 职责 |
|---|---|---|
| [substrate-installer-domain](../crates/substrate-installer-domain/README.zh-CN.md) | domain | 纯类型及规则，无 I/O、async、serde。 |
| [substrate-installer-app](../crates/substrate-installer-app/README.zh-CN.md) | app | 用例及端口；使用替代适配器进行测试。 |
| [substrate-installer-http](../crates/substrate-installer-http/README.zh-CN.md) | infra | GitHub、标签、crates.io、toolchain；断点续传、SHA-256、ETag 缓存及传入的 token。 |
| [substrate-installer-data](../crates/substrate-installer-data/README.zh-CN.md) | infra | 文本 Substrate Data 目录及 Needs；BinaryInstalledStore 原子保存二进制库存；错误包含路径、行、列及 SD 代码。 |
| [substrate-installer-process](../crates/substrate-installer-process/README.zh-CN.md) | infra | Rustup 和 Cargo、已安装工具检测、输出、暂停、进程树取消和 rustup bootstrap。 |
| [substrate-installer-archive](../crates/substrate-installer-archive/README.zh-CN.md) | infra | ZIP、tar.gz、tar.xz、Debian：文件或流、安全解压、保留普通权限及链接。 |
| [substrate-installer-fs](../crates/substrate-installer-fs/README.zh-CN.md) | infra | HomeLayout、staging、替换成功前保留旧目录的平台安装和快捷方式。 |

组合根选择适配器并提供目录、token、宿主信息及安装位置。

## 领域模型

| 模块 | 类型及规则 |
|---|---|
| ids | ComponentId、ProductId、WorkloadId、GroupId：小写 ASCII、数字、点、连字符和下划线；ItemId。 |
| texts | Label、Description、IconRef、ProgramName 及验证。 |
| versions | Version（接受 1.99、v0.6.1、21.0.5+11；非 semver 按文本排序且低于 semver）、VersionRequirement。 |
| platforms | Os、Arch、PlatformTag、PlatformAssets、SystemLibrary、Host。 |
| releases | Release、Asset、Sha256、AssetName、AssetSuffix、HttpUrl、PublishedAt、ArchiveKind。 |
| sources | Source：GithubRelease、GitTag、CratesIo、Rustup、RustTargets；SystemPackage、SourceKind。 |
| channel | Catalog 检查 ID 唯一性、悬空引用及需求循环；Product、Workload、Component、Group、Installer、Item。 |
| choice | Selection、Why：每个组件被选中的原因。 |
| changes | Change：安装、更新、删除；dependency_order 和 derive。检测到的系统组件不删除。 |
| planning | Plan、Mode。 |
| compat | Needs、Chosen、Conflict、check。 |
| inventory | Installed、InstalledSet、Found、Origin。 |
| events | Event、Outcome。 |

Adoptium 和 zig 不属于 Source；新增来源类型需增加变体和相应端口支持。

## 应用用例

`listing::compatible` 查询单个项目可安装版本，`listing::newest` 返回目录的 Available 及来源错误。plans 创建 `for_selection`、`for_program`、`for_removal`，检查 `conflicts`，通过 `survey` 合并库存与系统检测结果。

`Installer::apply(&plan, options, &cancel)` 发送 Started，每次变更前检查取消，执行操作、保存结果并发送 Installed 或 Removed，最后发送包含 Outcome（completed、cancelled、failed）的 Finished。首次错误即停止，已执行的变更保留且已记录。

- InstallWhileDownloading：组件归档通过 Downloader::stream 和 Unpacker::unpack_stream 在下载时解压至 staging，然后移动到目标位置。其他文件先完成下载再安装。
- DownloadAllThenInstall：先下载全部文件；下载失败不修改系统。
- 更新先安装新版本，再删除旧文件，除非工具在同一位置替换（rustup、Cargo）。产品的其他版本也会删除。
- 产品和安装器自身的下载交给平台的 ProductInstaller。
- 安装后删除缓存下载，除非 DownloadCache::Keep。

## 端口

| 端口 | 方法 | 职责 |
|---|---|---|
| ReleaseSource | releases | 可用版本，最新优先。 |
| Downloader | download、stream | 续传、完整性、取消、进度。 |
| Unpacker | unpack_file、unpack_stream | 安全解压到 staging。 |
| InstalledStore | read、write | 已安装库存。 |
| ToolRunner | run | 执行类型化工具命令。 |
| InstallLayout | destination、cache_file、staging | 纯位置决策。 |
| InstallFiles | promote、remove | 文件系统移动和删除。 |
| ProductInstaller | install、remove、forget_other_versions | 特定平台程序安装。 |
| SystemDetector | detect | 查找已安装工具与组件。 |
| EventSink | emit | 进度事件。 |

端口为阻塞 Send + Sync trait，任务在后台线程运行。每个端口定义自身错误枚举并保留适配器错误原因。精确签名见[端口 API](https://docs.rs/substrate-installer-app/latest/substrate_installer_app/ports/)。

CancelToken 在工作块之间检查；暂停等待、取消返回错误。ToolCommand 已类型化；适配器生成命令行，必要时获取 rustup，并管理进程组。

## 产品集成及边界

此引擎从 Yog Installer 提取。产品拥有目录、开发新闻及 UI；适配器是否已集成需要检查具体依赖。Needs 由适配器下载 Catalog::manifest 对应资源后解析，plans::conflicts 接收已解析数据。Host 也由适配器提供。parse_catalog 拒绝未知 Source 类型并报告行和类型。开发新闻可由 compatible 构建，不属于 listing。

Linux：私有 Debian 安装在未提供根目录 icon.png 时，从 usr/share/icons/hicolor/&lt;size&gt;/apps/&lt;program&gt;.png 解析图标。启动器使用绝对图标路径。该修复已包含于 substrate-installer-fs 0.1.4。

0.7 候选版将归档适配器升级至 lzma-rust2 0.26；tar.xz 和 Debian 解包继续限制路径及链接。产品集成不变。见[归档适配器](../crates/substrate-installer-archive/README.zh-CN.md)及[依赖审查](dependency-audit.zh-CN.md)。
