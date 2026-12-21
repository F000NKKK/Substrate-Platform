import { registerTranslations } from "../i18n";
import { ZH } from "./zh";

registerTranslations(ZH, {
  "Data inspector": "数据检查器",
  "value": "值",
  "none": "无",
  "default": "默认值",
  "missing": "缺失",
  "{count} item": {other: "{count} 项"},
  "{count} entry": {other: "{count} 条记录"},
  "Expected {expected}, found {found}.": "应为 {expected}，实际为 {found}。",
  "Unknown variant {name}.": "未知变体 {name}。",
  "No definition named {name}.": "没有名为 {name} 的定义。",
  "Required value is missing.": "缺少必填值。",
  "Enter a number.": "请输入数字。",
  "Enter a whole number.": "请输入整数。",
  "Enter a value from {min} to {max}.": "请输入 {min} 到 {max} 之间的值。",
  "Value of {name}": "{name} 的值",
  "Variant of {name}": "{name} 的变体",
  "{count} problems inside": "其中有 {count} 个问题",
  "{at}: expected {expected}, found {found}.": "{at}：应为 {expected}，实际为 {found}。",
  "{at}: unknown shape kind {found}.": "{at}：未知结构类型 {found}。",
  "{at}: unknown definition kind {found}.": "{at}：未知定义类型 {found}。",
  "{at}: no definition named {name}.": "{at}：没有名为 {name} 的定义。",
});
