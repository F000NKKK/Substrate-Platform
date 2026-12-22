# Карта контекстов

[English](context-map.md) | Русский | [简体中文](context-map.zh-CN.md)

Ограниченные контексты Substrate Platform и их связи ([Craftbook §7.2](https://github.com/F000NKKK/craftbook/blob/main/rust/07-architecture-ddd.md#72-bounded-contexts-and-the-context-map)). Терминология описана в [глоссарии](glossary.ru.md).

## Текущее состояние

Прежний фасад `substrate-platform` разделён на отдельные доменные крейты, сценарии приложения и адаптеры. Модель проекта и состояние IDE также выделены. Установщик включает HTTP, Substrate Data, процессы, архивы и файловую систему. `tauri-plugin-substrate` является корнем композиции Tauri, React и egui — независимыми адаптерами представления.

## Контексты

| Контекст | Реализация | Ответственность и граница |
|---|---|---|
| message | `substrate-message` | Общее ядро переводимых пользовательских сообщений. |
| workspace | `substrate-workspace-domain`, `-app`, `-fs` | Открытые папки, работа с ними, файлы продукта как текст; порт PathResolver и дисковый адаптер. |
| source-control | `substrate-git-domain`, `-app`, `-gitcli` | Git-операции через исполняемый файл; gitcli преобразует porcelain-вывод в типы. |
| search | `substrate-search-domain`, `-app`, `-ignore` | Поиск и замена в файлах; обход с учётом .gitignore. |
| run | `substrate-run-domain`, `-app`, `-process`, `-toml` | Задачи и workflow с журналом; ProcessLauncher, системный и TOML-адаптеры. |
| terminal | `substrate-terminal-domain`, `-app`, `-pty` | Сеансы PTY и установленные оболочки через PtyOpener. |
| language-server | `substrate-lsp-domain`, `-app`, `-toml` | Языки и серверы продукта, LSP; конфигурация TOML и запуск через ServiceLauncher. |
| graphics primitives | `ui/src/infra/graphics.ts` | Размер буфера canvas и вписывание прямоугольников; специфический рендер, playback и timelines остаются в продукте. |
| editor intelligence | `ui/src/lsp` | Единые автодополнение, документация, семантическая подсветка, навигация, ссылки и CodeLens; LanguageIntelligenceProvider подключает анализаторы, сервер объявляет легенду и поддерживаемые команды, отдельных попапов языков нет. |
| debug-adapter | `substrate-dap-domain`, `-app`, `-toml` | DAP-адаптеры продукта; TOML и ServiceLauncher. |
| project-model | `substrate-project-domain`, `-app`, `-toml` | Решения и проекты; форматы реализует продукт через порты, TOML читает стандарты. |
| ide-state | `substrate-state-json` | Сохранение JSON; схему выбирает продукт. |
| installer | `substrate-installer-domain`, `-app`, `-http`, `-data`, `-process`, `-archive`, `-fs` | Каталоги, версии, выбор, планы, совместимость и инвентарь; порты в app, адаптеры в infra. См. [руководство](installer.ru.md). |
| process | `substrate-process` | Запуск программ с системным окружением, открытие ссылок и файлов. |
| design-system presentation | `ui/src/infra/tokens`, React, `substrate-ui-native` | Общие токены, независимые адаптеры React и egui; workflow принадлежит продукту. |
| host-ui-contract | `substrate-host-contract`, `tauri-plugin-substrate` | Каталог команд, событий и генератор TypeScript, интерфейсный плагин. |

`substrate-lock` (Locked/ReadWrite) и `substrate-framing` (Content-Length) являются общими примитивами.

## Связи

| Откуда | Куда | Вид | Причина |
|---|---|---|---|
| search | workspace | клиент–поставщик | Чтение через TextViews. |
| source-control | workspace | клиент–поставщик | Diff читает через TextViews. |
| source-control, run, terminal | process | клиент–поставщик | Программы используют системное окружение. |
| language-server, debug-adapter | run | клиент–поставщик | LogSink, остановка группы процессов. |
| language-server, debug-adapter | process | клиент–поставщик | Запуск с системным окружением. |
| host-ui-contract | message | опубликованный язык | Генерация шаблонов UI. |
| каждый контекст | message | общее ядро | Сообщения пользователю. |

`tauri-plugin-substrate` является корнем композиции и объединяет контексты.

## Правила

- Платформа не содержит продуктовых форматов или логики. Продукт реализует SolutionFormat/ProjectFormat и TextView для своих форматов.
- Контракт Tauri и соответствующий UI меняются вместе, включая имена команд, аргументы, события и payload.

В кандидате контекст editor intelligence также отвечает за согласованную навигацию, кодовые действия, кэширование подсказок и представление правок. Контекст workspace отвечает за защищённую замену и эксклюзивное создание; контракт хоста согласует поддержку перед правками. См. [Языковая поддержка](editor-intelligence.ru.md).
