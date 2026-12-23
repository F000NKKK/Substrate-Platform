import { expect, it } from "vitest";
import { vsDarkColorScheme, classicColorScheme } from "./presets";
import { readEditorColorScheme } from "./storage";

it("keeps previously customized colors and adds the independent roles", () => {
  const { typeParameter, macro, controlKeyword, ...old } = classicColorScheme;
  expect(readEditorColorScheme(old)).toEqual({ ...old, typeParameter: vsDarkColorScheme.typeParameter, macro: vsDarkColorScheme.macro, controlKeyword: vsDarkColorScheme.controlKeyword });
  expect(readEditorColorScheme(classicColorScheme)).toEqual(classicColorScheme);
  expect(readEditorColorScheme({ ...old, macro: null })).toBeNull();
  expect(readEditorColorScheme({ ...old, keyword: null })).toBeNull();
});
