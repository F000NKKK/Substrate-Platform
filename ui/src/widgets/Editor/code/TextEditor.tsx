import { useEffect, useMemo, useRef, type CSSProperties, type RefObject } from "react";
import { Annotation, Compartment, EditorSelection, EditorState, type Extension } from "@codemirror/state";
import { indentUnit } from "@codemirror/language";
import { getSearchQuery, SearchQuery, setSearchQuery } from "@codemirror/search";
import { EditorView } from "codemirror";
import { editorSetup } from "./editorSetup";
import { useTheme, type EditorPreferences } from "../../../infra/theme";
import { useStateStore } from "../../../infra/state";
import { useLocale } from "../../../infra/i18n";
import type { EditorProps } from "../registry/EditorBase";
import { minimalChange } from "./editorCommands";
import { editorKeymap } from "./editorKeymap";
import { quickFind } from "./findWidget";
import { editorPhrases } from "../registry/editorPhrases";
import { notifyEditorUpdate, registerEditorView } from "../registry/editorRegistry";
import { resolveEditorTheme } from "./editorThemes";
import { changeGutter } from "../gutters/changeGutter";
import { syncDiagnostics } from "../gutters/diagnosticsLint";
import type { Diagnostic } from "../../../infra/diagnostics";
import { languageSymbols, showLanguageSymbols, type SymbolRange } from "../../../lsp/languageSymbols";
import { ContextMenu,useContextMenu,type ContextMenuItem } from "../../ContextMenu";
import { pointRequest,type EditorPointRequest } from "./editorPointer";
import { editorContextMenuItems } from "./editorContextMenu";
import { codeActionMenu, closeCodeActionMenu, type CodeActionMenuState } from "../../../lsp/codeActionMenu";
import { formatOnTypeEnabled } from "../../../lsp/sourceEdits";
import { canCodeActions, cancelCodeActions, showCodeActionsAt } from "../../../lsp/languageIntelligence";
import "./TextEditor.css";

export interface TextEditorProps extends EditorProps {
  /** CodeMirror language support for this file kind — omit for plain, unhighlighted text. Every concrete language editor (JsonEditor, RustEditor, ...) is just this component composed with a fixed `language`. */
  language?: Extension;
  /** Extra CodeMirror extensions layered on top of the base set — the escape hatch a composing component (`CodeEditor`'s breakpoint gutter) uses instead of `TextEditor` knowing anything about what they're for. */
  extensions?: Extension[];
  /** Called once with the live `EditorView` right after it's created (the view lives for the component's whole lifetime — prop changes reconfigure it in place) — lets a composing component (that supplied `extensions`) dispatch its own transactions into it later, without `TextEditor` itself needing to know why. */
  onViewReady?: (view: EditorView) => void;
  /** Squiggles for this file's diagnostics (those with a `line`), with their quick fixes on hover. Synced in place; omit for none. */
  diagnostics?: readonly Diagnostic[];
  /** Optional product actions (debugger, designer, etc.) added to the shared editor menu. */
  contextMenu?: (request: EditorPointRequest) => ContextMenuItem[];
  /** Semantic ranges from a push-based analyzer, in the coordinates of its exact text. */
  semanticSnapshot?: { text: string; ranges: readonly SymbolRange[] };
}

/**
 * The base text-editing implementation shared by every language-specific
 * editor — a CodeMirror 6 instance. `content` seeds the document once at
 * mount; further changes flow *out* via `onChange` as the user types, never
 * back in as a prop (re-syncing from outside would fight the user's cursor
 * position) — except when the host bumps `contentVersion` (the file changed
 * on disk), which replaces the document with `content` once. Each open file
 * tab mounts its own `TextEditor` instance, so there's never a need to
 * re-point one instance at a different file's content.
 *
 * The live view is registered under `path` (see `useEditorView`), which is
 * how a host's menus/toolbar reach the active editor; font, tab size and
 * word wrap follow the theme's `editorPreferences` live. The find/replace
 * query is shared through the current `StateStore` (`"editor.search"`), so
 * every editor — and the next session — starts with the last one used.
 *
 * Deliberately knows nothing about breakpoints or any other code-editing
 * concern beyond plain text + syntax highlighting — see `CodeEditor`, which
 * composes this via `extensions`/`onViewReady` rather than this component
 * growing that logic itself.
 */
export function TextEditor({
  path,
  content,
  contentVersion,
  onChange,
  language,
  readOnly,
  extensions: extraExtensions,
  onViewReady,
  diagnostics,
  contextMenu,
  semanticSnapshot,
}: TextEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const shownActions = useRef<CodeActionMenuState | null>(null);
  const menuSerial = useRef(0);
  const contextMenuRef = useRef(contextMenu);
  contextMenuRef.current = contextMenu;
  const menu = useContextMenu<{ items: ContextMenuItem[]; serial: number }>(() => {
    shownActions.current = null;
    if (viewRef.current) cancelCodeActions(viewRef.current);
  });
  const menuRef = useRef(menu);
  menuRef.current = menu;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onViewReadyRef = useRef(onViewReady);
  onViewReadyRef.current = onViewReady;
  const { editorColors, editorPreferences } = useTheme();
  const locale = useLocale();
  const store = useStateStore();
  const storeRef = useRef(store);
  storeRef.current = store;

  // One compartment per prop that can change after mount — each is swapped
  // in place via `reconfigure` rather than recreating the view, which would
  // throw away undo history, selection and scroll position.
  const compartments = useMemo(
    () => ({
      language: new Compartment(),
      readOnly: new Compartment(),
      theme: new Compartment(),
      preferences: new Compartment(),
      phrases: new Compartment(),
      extra: new Compartment(),
    }),
    []
  );

  useEffect(() => {
    if (!containerRef.current) return;

    const extensions: Extension[] = [
      editorSetup,
      editorKeymap,
      quickFind,
      changeGutter,
      compartments.theme.of(resolveEditorTheme(editorColors)),
      compartments.preferences.of(preferencesExtension(editorPreferences)),
      compartments.phrases.of(editorPhrases()),
      compartments.language.of(language ?? []),
      compartments.readOnly.of(readOnlyExtension(readOnly)),
      compartments.extra.of(extraExtensions ?? []),
      EditorView.updateListener.of((update) => {
        const external = update.transactions.some((tr) => tr.annotation(externalContent));
        if (update.docChanged && !external) onChangeRef.current(update.state.doc.toString());
        if (update.docChanged || update.selectionSet || update.transactions.some((tr) => tr.reconfigured)) notifyEditorUpdate();
        const query = getSearchQuery(update.state);
        if (!query.eq(getSearchQuery(update.startState))) storeRef.current.set(SEARCH_STATE_KEY, toStoredQuery(query));
        const beforeMenu = update.startState.field(codeActionMenu, false);
        const afterMenu = update.state.field(codeActionMenu, false);
        if (beforeMenu !== afterMenu) {
          // Layout reads belong after the CodeMirror update, not inside it.
          queueMicrotask(() => {
            const view = update.view;
            if (viewRef.current !== view || view.state.field(codeActionMenu, false) !== afterMenu) return;
            if (!afterMenu) {
              if (shownActions.current) {
                shownActions.current = null;
                menuRef.current.close();
              }
              return;
            }
            if (!afterMenu.current()) return;
            const coords = afterMenu.anchor ?? (() => { const position = view.coordsAtPos(afterMenu.offset); return position ? {x:position.left,y:position.bottom} : undefined; })();
            if (!coords) { closeCodeActionMenu(view); return; }
            if (shownActions.current?.current !== afterMenu.current) menuSerial.current++;
            shownActions.current = afterMenu;
            const hostItems = contextMenuRef.current?.(pointRequest(view,afterMenu.offset));
            const items = editorContextMenuItems(view,afterMenu.offset,hostItems,afterMenu.items,!afterMenu.anchor);
            menuRef.current.openAtPosition({ items, serial: menuSerial.current }, coords.x, coords.y, view.contentDOM);
          });
        }

      }),
    ];

    const view = new EditorView({
      state: EditorState.create({ doc: content, extensions }),
      parent: containerRef.current,
    });
    viewRef.current = view;
    const savedQuery = fromStoredQuery(storeRef.current.get(SEARCH_STATE_KEY));
    if (savedQuery) view.dispatch({ effects: setSearchQuery.of(savedQuery) });
    if (diagnostics?.length) syncDiagnostics(view, diagnostics);
    onViewReadyRef.current?.(view);

    return () => {
      viewRef.current = null;
      view.destroy();
    };
    // Mount-only: every later prop change goes through a compartment below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useReconfigure(viewRef, compartments.language, language ?? EMPTY_EXTENSIONS);
  useReconfigure(viewRef, compartments.readOnly, useMemo(() => readOnlyExtension(readOnly), [readOnly]));
  useReconfigure(viewRef, compartments.theme, useMemo(() => resolveEditorTheme(editorColors), [editorColors]));
  useReconfigure(viewRef, compartments.preferences, useMemo(() => preferencesExtension(editorPreferences), [editorPreferences]));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useReconfigure(viewRef, compartments.phrases, useMemo(() => editorPhrases(), [locale]));
  useReconfigure(viewRef, compartments.extra, extraExtensions ?? EMPTY_EXTENSIONS);

  // Plain transactions, like breakpoints — not a reconfigure per change.
  const syncedDiagnostics = useRef(diagnostics);
  useEffect(() => {
    const view = viewRef.current;
    if (!view || syncedDiagnostics.current === diagnostics) return;
    syncedDiagnostics.current = diagnostics;
    syncDiagnostics(view, diagnostics ?? []);
  }, [diagnostics]);

  // Re-keyed on `path` so a renamed file's editor stays reachable under its
  // new path (the view itself lives on, undo history included).
  useEffect(() => {
    if (!viewRef.current) return;
    return registerEditorView(path, viewRef.current);
  }, [path]);

  const loadedVersion = useRef(contentVersion);
  useEffect(() => {
    const view = viewRef.current;
    if (!view || contentVersion === loadedVersion.current) return;
    loadedVersion.current = contentVersion;
    const current = view.state.doc.toString();
    if (current === content) return;
    // Only the differing middle is replaced, and the cursor stays put
    // (clamped), so a reload of a file that changed in one place doesn't
    // throw the user back to the top. Undoable, like VS Code's reload.
    const head = Math.min(view.state.selection.main.head, content.length);
    view.dispatch({
      changes: minimalChange(current, content),
      selection: EditorSelection.cursor(head),
      annotations: externalContent.of(true),
    });
  }, [contentVersion, content]);

  const hadSemanticSnapshot = useRef(false);
  useEffect(() => {
    const view = viewRef.current;
    if (!view?.state.field(languageSymbols, false)) return;
    if (semanticSnapshot) showLanguageSymbols(view, semanticSnapshot.text, semanticSnapshot.ranges);
    else if (hadSemanticSnapshot.current) showLanguageSymbols(view, view.state.doc.toString(), []);
    hadSemanticSnapshot.current = semanticSnapshot !== undefined;
  }, [semanticSnapshot, contentVersion]);

  // Font changes resize every line — CodeMirror only notices on its next
  // measure, so ask for one.
  useEffect(() => {
    viewRef.current?.requestMeasure();
  }, [editorPreferences.fontFamily, editorPreferences.fontSize]);

  const fontStyle = {
    "--sp-editor-font-size": `${editorPreferences.fontSize}px`,
    "--sp-editor-font-family": editorPreferences.fontFamily || undefined,
  } as CSSProperties;

  function closeMenu() {
    const view = viewRef.current;
    if (shownActions.current && view) {
      shownActions.current = null;
      cancelCodeActions(view);
    }
    menu.close();
  }
  function openContextMenu(event:MouseEvent){
    const view=viewRef.current;
    if(!view||!(event.target instanceof Node)||!view.dom.contains(event.target))return;
    if(event.target instanceof Element&&event.target.closest(".cm-tooltip,.cm-panel"))return;
    event.preventDefault();
    event.stopPropagation();
    const point=view.posAtCoords({x:event.clientX,y:event.clientY});
    const pos=point??view.state.selection.main.head;
    if(point!==null&&!view.state.selection.ranges.some(range=>!range.empty&&range.from<=pos&&pos<=range.to))
      view.dispatch({selection:EditorSelection.cursor(pos)});
    shownActions.current = null; cancelCodeActions(view);
    if (!showCodeActionsAt(view,pos,{x:event.clientX,y:event.clientY})) {
      menu.openAtPoint({items:editorContextMenuItems(view,pos,contextMenu?.(pointRequest(view,pos))),serial:++menuSerial.current},event);
    }
  }
  function openKeyboardMenu(event:KeyboardEvent){
    if(event.key==="Escape"&&viewRef.current){cancelCodeActions(viewRef.current);return;}
    const quick=(event.ctrlKey||event.metaKey)&&event.key==="."&&!event.shiftKey&&!event.altKey;
    if(!quick&&event.key!=="ContextMenu"&&!(event.key==="F10"&&event.shiftKey))return;
    const view=viewRef.current;
    if(!view||quick&&canCodeActions(view))return;
    const pos=view.state.selection.main.head,coords=view.coordsAtPos(pos);
    if(!coords)return;
    event.preventDefault();event.stopPropagation();
    shownActions.current = null; cancelCodeActions(view);
    if (!showCodeActionsAt(view,pos,{x:coords.left,y:coords.bottom})) {
      menu.openAtPosition({items:editorContextMenuItems(view,pos,contextMenu?.(pointRequest(view,pos))),serial:++menuSerial.current},coords.left,coords.bottom,view.contentDOM);
    }
  }
  // Capture before CodeMirror or the WebView can consume the native event.
  const menuHandlers=useRef({openContextMenu,openKeyboardMenu});
  menuHandlers.current={openContextMenu,openKeyboardMenu};
  useEffect(()=>{
    const container=containerRef.current;
    if(!container)return;
    const context=(event:MouseEvent)=>menuHandlers.current.openContextMenu(event);
    const keyboard=(event:KeyboardEvent)=>menuHandlers.current.openKeyboardMenu(event);
    container.addEventListener("contextmenu",context,true);
    container.addEventListener("keydown",keyboard,true);
    return()=>{
      container.removeEventListener("contextmenu",context,true);
      container.removeEventListener("keydown",keyboard,true);
    };
  },[]);
  return <><div ref={containerRef} className="sp-text-editor" style={fontStyle}/>
    <ContextMenu key={menu.target?.node.serial} target={menu.target} items={menu.target?.node.items??[]} onClose={closeMenu} keyboardNavigation/>
  </>;
}

/** Marks a transaction as a reload from outside (`contentVersion`) rather than a user edit — the update listener doesn't report it through `onChange`. */
const externalContent = Annotation.define<boolean>();

/** Tab size (and the matching indent unit) and word wrap — font family/size are CSS variables on the container instead (see TextEditor.css), since they don't need CodeMirror's involvement beyond a re-measure. */
function preferencesExtension(preferences: EditorPreferences): Extension {
  return [
    EditorState.tabSize.of(preferences.tabSize),
    formatOnTypeEnabled.of(preferences.formatOnType),
    indentUnit.of(" ".repeat(preferences.tabSize)),
    preferences.wordWrap ? EditorView.lineWrapping : [],
  ];
}

const EMPTY_EXTENSIONS: Extension[] = [];

function readOnlyExtension(readOnly: boolean | undefined): Extension {
  return readOnly ? [EditorView.editable.of(false), EditorState.readOnly.of(true)] : [];
}

const SEARCH_STATE_KEY = "editor.search";

interface StoredQuery {
  search: string;
  replace: string;
  caseSensitive: boolean;
  regexp: boolean;
  wholeWord: boolean;
}

function toStoredQuery(q: SearchQuery): StoredQuery {
  return { search: q.search, replace: q.replace, caseSensitive: q.caseSensitive, regexp: q.regexp, wholeWord: q.wholeWord };
}

function fromStoredQuery(value: unknown): SearchQuery | null {
  const v = value as StoredQuery | null;
  if (!v || typeof v.search !== "string" || !v.search) return null;
  return new SearchQuery({
    search: v.search,
    replace: typeof v.replace === "string" ? v.replace : "",
    caseSensitive: v.caseSensitive === true,
    regexp: v.regexp === true,
    wholeWord: v.wholeWord === true,
  });
}

/** Swaps `compartment`'s content whenever `extension`'s identity changes after mount (the mount itself already installed the initial value). */
function useReconfigure(viewRef: RefObject<EditorView | null>, compartment: Compartment, extension: Extension) {
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    viewRef.current?.dispatch({ effects: compartment.reconfigure(extension) });
  }, [viewRef, compartment, extension]);
}
