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
});
