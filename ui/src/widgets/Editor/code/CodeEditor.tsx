import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { keymap,type EditorView } from "@codemirror/view";
import { t } from "../../../infra/i18n";
import { breakpointGutter, syncBreakpoints, syncExecutionLine } from "../gutters/breakpointGutter";
import { hostHoverTips, type EditorHoverProvider, type HoverPortals } from "./editorPointer";
import { TextEditor, type TextEditorProps } from "./TextEditor";

/**
 * A *code* editor's contract — everything `TextEditorProps` has, plus
 * breakpoint gutter support. Deliberately its own component (not just
 * `TextEditor` re-typed): most language editors built on `TextEditor`
 * (`JsonEditor`, `YamlEditor`, ...) are data/config/prose formats with no
 * notion of a breakpoint. Only genuine programming-language editors
 * (`RustEditor`, `JavaEditor`, `PythonEditor`, `GroovyEditor`,
 * `ShellEditor`) compose `CodeEditor` instead of `TextEditor` directly, so
 * only they can be passed `breakpoints` at all — a `JsonEditor` caller gets
 * a compile error trying to, exactly as it should.
 */
export interface CodeEditorProps extends TextEditorProps {
  /** Lines (1-indexed) with a breakpoint set. Omit entirely for no gutter. */
  breakpoints?: ReadonlySet<number>;
  /** Called when the user toggles a breakpoint via the gutter — see `breakpoints`. */
  onToggleBreakpoint?: (line: number) => void;
  /** The line (1-indexed) a paused debugger is stopped at in this file — drawn as an arrow in the breakpoint gutter plus a highlighted line, and scrolled into view. Needs `onToggleBreakpoint` (the gutter). */
  executionLine?: number | null;
  /**
   * Asked whenever the mouse rests over the text — return a popup to show
   * there (a debugger's DataTip), or `null` for none. Read on every hover,
   * so it can change freely without reconfiguring the editor.
   */
  hoverTip?: EditorHoverProvider;

}

/**
 * Composes `TextEditor` via its generic `extensions`/`onViewReady` escape
 * hatches to add a breakpoint gutter, instead of `TextEditor` itself
 * knowing anything about breakpoints — keeps the two concerns (plain text
 * editing vs. debugger-aware code editing) in separate components rather
 * than one growing conditional logic for the other.
 */
export function CodeEditor({
  breakpoints,
  onToggleBreakpoint,
  executionLine = null,
  hoverTip,
  contextMenu,
  extensions: extraExtensions,
  ...rest
}: CodeEditorProps) {
  const viewRef = useRef<EditorView | null>(null);
  const onToggleRef = useRef(onToggleBreakpoint);
  onToggleRef.current = onToggleBreakpoint;
  const hoverTipRef = useRef(hoverTip);
  hoverTipRef.current = hoverTip;

  // Hover popups' React content, keyed by the tooltip element CodeMirror
  // created for it — rendered below as portals, so the content lives in
  // this component's tree and sees the host's contexts.
  const [tips, setTips] = useState<ReadonlyMap<HTMLElement, { key: number; content: ReactNode }>>(() => new Map());
  const nextTip = useRef(0);
  const portals = useMemo<HoverPortals>(
    () => ({
      mount: (dom, content) => {
        const key = nextTip.current++;
        setTips((m) => new Map(m).set(dom, { key, content }));
      },
      unmount: (dom) =>
        setTips((m) => {
          const next = new Map(m);
          next.delete(dom);
          return next;
        }),
    }),
    []
  );

  const extensions = useMemo(
    () => [
      ...(onToggleBreakpoint ? [breakpointGutter((line) => onToggleRef.current?.(line)),keymap.of([{key:"F9",run:view=>{
        onToggleRef.current?.(view.state.doc.lineAt(view.state.selection.main.head).number);return true;
      }}])] : []),
      ...(hoverTip ? [hostHoverTips(() => hoverTipRef.current, portals)] : []),
      ...(extraExtensions ?? []),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [!!onToggleBreakpoint, !!hoverTip, extraExtensions]
  );

  // Breakpoints are synced as plain transactions into the live view, not
  // passed through `extensions`: that would reconfigure the gutter on every
  // toggle (including ones from outside this editor instance — e.g. a debug
  // panel's own toggle) for what is really just a state update.
  useEffect(() => {
    if (viewRef.current && breakpoints) syncBreakpoints(viewRef.current, breakpoints);
  }, [breakpoints]);

  useEffect(() => {
    if (viewRef.current && onToggleRef.current) syncExecutionLine(viewRef.current, executionLine);
  }, [executionLine]);

  return (
    <div style={{ display: "contents" }}>
      <TextEditor
        {...rest}
        extensions={extensions}
        contextMenu={request=>[
          ...(contextMenu?.(request)??[]),
          ...(onToggleBreakpoint?[{label:t(breakpoints?.has(request.line)?"Remove Breakpoint":"Insert Breakpoint"),shortcut:"F9",onSelect:()=>onToggleBreakpoint(request.line)}]:[]),
        ]}
        onViewReady={(view) => {
          viewRef.current = view;
          rest.onViewReady?.(view);
          if (breakpoints) syncBreakpoints(view, breakpoints);
          if (onToggleRef.current && executionLine !== null) syncExecutionLine(view, executionLine);
        }}
      />
      {[...tips].map(([dom, tip]) => createPortal(tip.content, dom, tip.key))}
    </div>
  );
}
