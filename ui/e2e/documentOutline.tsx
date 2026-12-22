// Browser fixture for the generic LSP outline. These are explicit protocol
// responses, not a Rust parser or a claim that rust-analyzer was launched.
import { createRoot } from "react-dom/client";
import { rust } from "@codemirror/lang-rust";
import { ThemeProvider } from "../src/infra/theme";
import { StateStoreProvider, localStorageStore } from "../src/infra/state";
import { CodeEditor } from "../src/widgets/Editor/code/CodeEditor";
import { DocumentSymbolOutline } from "../src/lsp/DocumentSymbolOutline";
import { lspExtension } from "../src/lsp/lspExtension";
import { LspSession } from "../src/lsp/lspSession";
import type { LspHost } from "../src/lsp/lspHost";
import { PanelSurface } from "../src/dock/PanelSurface/PanelSurface";
import { installTauriMock } from "./tauriMock.mjs";
import "../src/infra/tokens/tokens.css";
import "../src/infra/tokens/base.css";
import "../src/dock/dock.css";

installTauriMock();
const lines = [
  "mod example {",
  "    fn compute(value: i32) -> i32 {",
  "        value",
  "    }",
  "    mod nested {",
  "        fn compute(left: i32, right: i32) -> i32 {",
  "            left + right",
  "        }",
  "    }",
  "}",
  "",
  "fn last() {}",
];
const source = lines.join("\n");
const range = (line: number, from: number, endLine: number, to: number) =>
  ({ start: { line, character: from }, end: { line: endLine, character: to } });
const method = (line: number, endLine: number, indent: number, name: string) => ({
  name, kind: 12, detail: lines[line].trim().split(" {")[0],
  range: range(line, indent, endLine, lines[endLine].length),
  selectionRange: range(line, indent + 3, line, indent + 3 + name.length),
});
interface FixtureSymbol {
  name: string;
  kind: number;
  detail?: string;
  range: ReturnType<typeof range>;
  selectionRange: ReturnType<typeof range>;
  children?: FixtureSymbol[];
}
const symbols: FixtureSymbol[] = [{
  name: "example", kind: 2, range: range(0, 0, 9, 1), selectionRange: range(0, 4, 0, 11),
  children: [
    method(1, 3, 4, "compute"),
    { name: "nested", kind: 2, range: range(4, 4, 8, 5), selectionRange: range(4, 8, 4, 14),
      children: [method(5, 7, 8, "compute")] },
  ],
}, method(11, 11, 0, "last")];
function shiftSymbol(symbol: FixtureSymbol): FixtureSymbol {
  const shift = (r: ReturnType<typeof range>) => range(r.start.line + 1, r.start.character, r.end.line + 1, r.end.character);
  return { ...symbol, range: shift(symbol.range), selectionRange: shift(symbol.selectionRange),
    children: symbol.children?.map(shiftSymbol) };
}
let requests = 0;
let releaseRefresh: (() => void) | undefined;
const empty = async () => {};
const host: LspHost = {
  languages: async () => [], start: async () => ({ documentSymbolProvider: true }),
  request: async <T,>(_root: string, _language: string, command: string) => {
    if (command !== "textDocument/documentSymbol") return null as T;
    requests++;
    if (requests === 1) return symbols as T;
    // Keep an edit refresh pending so the browser can exercise stale rows.
    return await new Promise<T>(resolve => {
      releaseRefresh = () => {
        releaseRefresh = undefined;
        resolve(symbols.map(shiftSymbol) as T);
      };
    });
  },
  notify: empty, didOpen: empty, didClose: empty, didChange: empty, didSave: empty,
  stop: empty, onNotification: async () => () => {}, onOutput: async () => () => {},
};
const path = "/fixture/outline.rs";
const session = new LspSession(host, "/fixture", "generic");
const language = rust();
const extensions = [lspExtension(session, path)];

createRoot(document.getElementById("root")!).render(
  <ThemeProvider><StateStoreProvider store={localStorageStore}>
    <div style={{ height: "100%", display: "grid", gridTemplateColumns: "minmax(0, 1fr) 340px", gap: 8, padding: 12 }}>
      <CodeEditor path={path} content={source} onChange={() => {}} language={language} extensions={extensions}
        onViewReady={view => {
          Object.assign(window, { outlineProbe: {
            move(line: number, column: number) {
              view.dispatch({ selection: { anchor: view.state.doc.line(line).from + column } });
              view.focus();
            },
            insertPrefix: () => view.dispatch({ changes: { from: 0, insert: "\n" } }),
            releaseRefresh: () => releaseRefresh?.(),
            state: () => ({ requests, focused: view.hasFocus, head: view.state.selection.main.head, pending: !!releaseRefresh }),
          } });
        }} />
      <PanelSurface panelId="outline" title="Document structure" pinned={true} onTogglePin={() => {}} onClose={() => {}}>
        <DocumentSymbolOutline path={path} />
      </PanelSurface>
    </div>
  </StateStoreProvider></ThemeProvider>,
);
