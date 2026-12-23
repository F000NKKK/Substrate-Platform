import { highlightingFor } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { tags } from "@lezer/highlight";
import { expect, it } from "vitest";
import { vsDarkColorScheme, classicColorScheme } from "../../../infra/theme/presets";
import { resolveEditorTheme } from "./editorThemes";

it("maps control-flow keywords to a separate configurable lexical highlight role", () => {
  for (const scheme of [vsDarkColorScheme, classicColorScheme]) {
    expect(scheme.controlKeyword).not.toEqual(scheme.keyword);
    const state = EditorState.create({ extensions: resolveEditorTheme(scheme) });
    const keyword = highlightingFor(state, [tags.keyword]);
    const control = highlightingFor(state, [tags.controlKeyword]);
    expect(keyword).toBeTruthy();
    expect(control).toBeTruthy();
    expect(control).not.toEqual(keyword);
    expect(highlightingFor(state, [tags.typeName])).not.toEqual(control);
  }
});
