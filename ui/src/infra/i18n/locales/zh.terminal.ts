import { registerTranslations } from "../i18n";
import { ZH } from "./zh";
import { messages } from "../../host/host.generated";
const terminal = messages.terminal;

registerTranslations(ZH, {
  "Terminal": "终端",
  "New Terminal": "新建终端",
  "Split Terminal": "拆分终端",
  "Kill Terminal": "终止终端",
  "Close Terminal": "关闭终端",
  "More Actions": "更多操作",
  "Clear Terminal": "清除终端",
  "Command Prompt": "命令提示符",
  [terminal.cantStart]: "无法启动 Shell：{error}",
  [terminal.failed]: "终端出错：{error}",
});
