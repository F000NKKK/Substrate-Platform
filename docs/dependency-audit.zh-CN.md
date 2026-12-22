# 依赖审查

[English](dependency-audit.md) | [Русский](dependency-audit.ru.md) | 简体中文

在工作区根使用已提交的 Cargo.lock 运行 `cargo deny check`；CI 还执行 Craftbook 策略检查。license-not-encountered 表示共同 Craftbook 策略允许的许可证未出现在当前依赖图，不代表无许可证软件或漏洞。许可证允许列表应与 Craftbook 一致，不应按平台删减。被禁止的许可证、yanked 依赖、未知来源以及未忽略的 advisories 仍属于错误。

Multiple-version 表示解析图中存在不同 semver 版本。在候选提交 f469252 的 Cargo.lock 中有 38 个名称出现多个版本（完整目标图，不是重复二进制数量）。例如 swift-rs 引入旧 base64，WebKitGTK/portable-pty 引入 bitflags 1，Tauri codegen/wry 使用旧 sha2，ring 和 Tauri 需要不同 getrandom，GTK 宏保留旧 proc-macro-crate/syn，外部消费者使用 windows-sys 0.45、0.52、0.61 和 0.101。工作区直接使用 sha2 0.11 和 windows-sys 0.101。更新直接依赖不能改变外部库不兼容的版本约束。

使用 `cargo tree -d --workspace --all-features` 与 `cargo tree -i NAME@VERSION --workspace --all-features` 分析。仅在实际测试支持时移除未使用直接依赖或更新兼容的上游消费者。不要强制不兼容版本、添加宽泛 advisory 例外、隐藏重复或削弱许可证/来源策略以美化报告。deny.toml 记录的 proc-macro-error 例外来自 Tauri 的 glib-macros 构建依赖；上游替换后重新评估。

0.7 候选版的依赖更新已通过 quality 和 Windows terminal 工作流。后续更新可能改变依赖图，发布前应在准确提交上重新审查。
