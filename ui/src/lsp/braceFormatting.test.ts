import { EditorState } from "@codemirror/state";
import { rust } from "@codemirror/lang-rust";
import { StreamLanguage } from "@codemirror/language";
import { csharp } from "@codemirror/legacy-modes/mode/clike";
import { describe, expect, it } from "vitest";
import { closingBraceScope } from "./braceFormatting";

describe("syntactically matched close brace", () => {
  for (const [name, syntax] of [["Rust", rust()], ["stream grammar", StreamLanguage.define(csharp)]] as const) {
    it(`ignores braces inside comments/strings and matches the innermost code block in ${name}`, () => {
      const source='fn outer() {\n  if true {\n    let s = "{";  /* } { */\n    // }\n  }\n}';
      const state=EditorState.create({doc:source,extensions:[syntax]});
      expect(closingBraceScope(state,source.indexOf('/* }')+4)).toBeUndefined();
      expect(closingBraceScope(state,source.indexOf('// }')+4)).toBeUndefined();
      expect(closingBraceScope(state,source.lastIndexOf("}")-1)).toEqual({from:source.indexOf("{",source.indexOf("if true")),to:source.lastIndexOf("}")-1});
    });
    it(`rejects a brace typed into a quoted string or without any opener in ${name}`, () => {
      for (const source of ['fn outer() { let s = "}";', 'fn outer() { // }', '}']) {
        const state=EditorState.create({doc:source,extensions:[syntax]});
        expect(closingBraceScope(state,source.lastIndexOf("}")+1)).toBeUndefined();
      }
    });
  }
});
