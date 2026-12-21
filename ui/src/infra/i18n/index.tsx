export { t, tn, pt, contextKey, T, useT, useLocale, resolvedLocale, setLocale, localeFollowsSystem, registerTranslations, availableLocales, formatShortcut, withShortcut } from "./i18n";
export type { LocaleInfo, Messages, PluralForms } from "./i18n";
export { errorText, isBackendMessage, messageText } from "./errorText";
export type { BackendMessage } from "./errorText";

export { RU } from "./locales/ru";
export { ZH } from "./locales/zh";

// The platform's own translations, by area, registered on import.
import "./locales/ru";
import "./locales/ru.dap";
import "./locales/ru.editor";
import "./locales/ru.errorList";
import "./locales/ru.files";
import "./locales/ru.git";
import "./locales/ru.inspector";
import "./locales/ru.lsp";
import "./locales/ru.output";
import "./locales/ru.project";
import "./locales/ru.search";
import "./locales/ru.settings";
import "./locales/ru.shell";
import "./locales/ru.state";
import "./locales/ru.terminal";
import "./locales/ru.widgets";

// Simplified Chinese uses the same platform-owned keys.
import "./locales/zh";
import "./locales/zh.dap";
import "./locales/zh.editor";
import "./locales/zh.errorList";
import "./locales/zh.files";
import "./locales/zh.git";
import "./locales/zh.inspector";
import "./locales/zh.lsp";
import "./locales/zh.output";
import "./locales/zh.project";
import "./locales/zh.search";
import "./locales/zh.settings";
import "./locales/zh.shell";
import "./locales/zh.state";
import "./locales/zh.terminal";
import "./locales/zh.widgets";
