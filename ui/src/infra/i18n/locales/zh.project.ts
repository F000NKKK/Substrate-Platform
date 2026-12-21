import { registerTranslations } from "../i18n";
import { ZH } from "./zh";
import { messages } from "../../host/host.generated";
const project = messages.project;
const workspace = messages.workspace;
const started = messages.process;

registerTranslations(ZH, {
  [project.invalidStandards]: "项目标准列表无效：{error}",
  [project.noFormat]: "此应用无法识别 {path} 的格式。",
  [project.dependencyCycle]: "{project} 通过生成依赖项依赖自身。",
  [project.unknownDependency]: "{project} 依赖不在解决方案中的 {dependency}。",
  [workspace.nothingOpen]: "未打开项目。",
  [workspace.notOnDisk]: "磁盘上未找到 {path}。",
  [workspace.outside]: "{path} 不在任何已打开的项目中。",
  [started.notALink]: "{url} 不是网页或电子邮件链接。",
  [started.cantStart]: "无法启动 {program}：{error}",
});
