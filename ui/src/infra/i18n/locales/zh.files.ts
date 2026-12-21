import { registerTranslations } from "../i18n";
import { ZH } from "./zh";
import { messages } from "../../host/host.generated";
const fs = messages.fs;

registerTranslations(ZH, {
  [fs.notAFile]: "{path} 不是文件。",
  [fs.alreadyExists]: "{path} 已存在。",
  [fs.intoItself]: "不能将文件夹复制到自身中。",
  [fs.failed]: "{path}：{error}",
  [fs.batchRecovery]: "{path}：{error}。恢复副本：{recovery}",
  "Delete selected items": "删除选中项",
  "Delete these items and their sidecar files from disk? {names}": "要从磁盘删除这些项目及其附属文件吗？{names}",
  "Enter a valid portable file name.": "请输入跨平台有效的文件名。",
  "\"{name}\" already exists here.": "此处已存在“{name}”。",
  "New Folder": "新建文件夹",
  "New File": "新建文件",
  "Rename": "重命名",
  "Delete": "删除",
  "Name": "名称",
});
