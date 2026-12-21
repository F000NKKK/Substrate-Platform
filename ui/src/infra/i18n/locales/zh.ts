import { registerTranslations, type LocaleInfo } from "../i18n";

/** Simplified Chinese, registered by all platform catalogs. */
export const ZH: LocaleInfo = { id: "zh-CN", name: "简体中文" };

registerTranslations(ZH, {
  "OK": "确定",
  "Cancel": "取消",
  "Close": "关闭",
  "Delete": "删除",
  "Create": "创建",
  "Cut": "剪切",
  "Copy": "复制",
  "Paste": "粘贴",
  "Dismiss": "忽略",
  "Add": "添加",
  "Remove": "移除",
  "Retry": "重试",
  "Open": "打开",
  "Loading…": "正在加载…",
  "Copy Full Path": "复制完整路径",
});
