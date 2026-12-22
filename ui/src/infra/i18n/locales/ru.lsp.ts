import { registerTranslations } from "../i18n";
import { messages } from "../../host/host.generated";
import { RU } from "./ru";

const lsp = messages.lsp;

/** Language servers in Russian. */
registerTranslations(RU, {
  [lsp.invalidList]: "Список языков некорректен: {error}",
  [lsp.noServer]: "Для языка {language} нет языкового сервера.",
  [lsp.cantStart]: "Не удалось запустить языковой сервер {server}: {error}",
  [lsp.failed]: "Ошибка языкового сервера {server}: {error}",
  [lsp.stopped]: "Языковой сервер {server} остановлен.",
  [lsp.timedOut]: "{server} не ответил на {method} вовремя.",
  [lsp.error]: "{server} не смог выполнить {method}: {error}",
  "{title}: finished.": "{title}: завершено.",
  "Language server reconnected.": "Языковой сервер восстановлен.",
  "Restarting language server in {seconds} s.": "Перезапуск языкового сервера через {seconds} с.",
  "Open a text document to see its structure.": "Откройте текстовый документ, чтобы увидеть его структуру.",
  "Document symbols are not supported.": "Символы документа не поддерживаются.",
  "The language server did not return document symbols.": "Языковой сервер не вернул символы документа.",
  "No document symbols.": "В документе нет символов.",
  "Search document symbols": "Поиск по структуре документа",
  "No matching document symbols.": "Нет совпадающих символов документа.",
  "Matches: {count}": "Совпадений: {count}",
  "No available code actions.": "Нет доступных действий с кодом.",
  "Source changed; repeat the code action.": "Код изменился; повторите действие.",
  "The language server did not return code action edits.": "Языковой сервер не вернул правки кода.",
  "Diagnostic Fixes": "Исправления диагностики",
  "Code action did not return an applicable text edit.": "Действие не вернуло применимую правку.",
});
