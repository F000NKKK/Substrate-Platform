import { registerTranslations } from "../i18n";
import { ZH } from "./zh";
import { messages } from "../../host/host.generated";
const dap = messages.dap;

registerTranslations(ZH, {
  [dap.invalidList]: "调试适配器列表无效：{error}",
  [dap.noAdapter]: "未找到调试适配器 {adapter}。",
  [dap.cantStart]: "无法启动调试适配器 {adapter}：{error}",
  [dap.failed]: "调试适配器 {adapter} 出错：{error}",
  [dap.stopped]: "调试适配器 {adapter} 已停止。",
  [dap.timedOut]: "{adapter} 未能及时响应 {command}。",
  [dap.error]: "{adapter} 无法执行 {command}：{error}",
  "Start Debugging": "开始调试",
  "Stop Debugging": "停止调试",
  "Continue": "继续",
  "Pause": "暂停",
  "Step Over": "逐过程",
  "Step Into": "逐语句",
  "Step Out": "跳出",
  "Call Stack": "调用堆栈",
  "Variables": "变量",
  "The program is running.": "程序正在运行。",
  "Not paused.": "执行未暂停。",
});
