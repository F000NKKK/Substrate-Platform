import { registerTranslations } from "../i18n";
import { ZH } from "./zh";
import { messages } from "../../host/host.generated";
const lsp = messages.lsp;

registerTranslations(ZH, {
  [lsp.invalidList]: "语言列表无效：{error}",
  [lsp.noServer]: "没有适用于 {language} 的语言服务器。",
  [lsp.cantStart]: "无法启动语言服务器 {server}：{error}",
  [lsp.failed]: "语言服务器 {server} 出错：{error}",
  [lsp.stopped]: "语言服务器 {server} 已停止。",
  [lsp.timedOut]: "{server} 未能及时响应 {method}。",
  [lsp.error]: "{server} 无法执行 {method}：{error}",
  "{title}: finished.": "{title}：已完成。",
  "Language server reconnected.": "语言服务器已重新连接。",
  "Restarting language server in {seconds} s.": "将在 {seconds} 秒后重新启动语言服务器。",
  "Open a text document to see its structure.": "打开文本文档以查看其结构。",
  "Document symbols are not supported.": "不支持文档符号。",
  "The language server did not return document symbols.": "语言服务器未返回文档符号。",
  "No document symbols.": "没有文档符号。",
  "Search document symbols": "搜索文档符号",
  "No matching document symbols.": "没有匹配的文档符号。",
  "Matches: {count}": "匹配项：{count}",
});
