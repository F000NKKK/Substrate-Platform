import type { AccentColor, EditorColorKey, EditorColorProfile, EditorColorScheme, EditorPreferences, EditorThemeId } from "./types";

/** Named accent swatches offered by the color picker, alongside the free color wheel. */
export const accentPresets: readonly AccentColor[] = [
  { h: 152, s: 45, l: 42 }, // emerald — the default accent
  { h: 291, s: 55, l: 52 }, // studio purple
  { h: 210, s: 70, l: 52 }, // azure
  { h: 12, s: 68, l: 54 }, // ember
  { h: 44, s: 75, l: 52 }, // amber
];

export const defaultAccent: AccentColor = accentPresets[0];

export const defaultEditorTheme: EditorThemeId = "vs-dark";

export const defaultEditorPreferences: EditorPreferences = { fontFamily: "", fontSize: 13, tabSize: 4, wordWrap: true, formatOnSave: true, formatOnType: true };

/** Brings every field into a usable range — applied to anything stored or set, so a typo'd font size of 0 or 400 can't make the editor unusable. */
export function clampEditorPreferences(p: EditorPreferences): EditorPreferences {
  const clamp = (n: number, min: number, max: number, fallback: number) =>
    Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
  return {
    fontFamily: p.fontFamily.trim(),
    fontSize: clamp(p.fontSize, 8, 40, defaultEditorPreferences.fontSize),
    tabSize: clamp(p.tabSize, 1, 16, defaultEditorPreferences.tabSize),
    wordWrap: p.wordWrap,
    formatOnSave: p.formatOnSave,
    formatOnType: p.formatOnType,
  };
}

/** Every color key a settings page should list, in the order it should list them — background/foreground/selection/cursor first (the "shared chrome" of the editor), then one row per syntax category. */
export const editorColorKeys: readonly EditorColorKey[] = [
  "background",
  "foreground",
  "selection",
  "cursor",
  "keyword",
  "controlKeyword",
  "string",
  "comment",
  "number",
  "type",
  "typeParameter",
  "macro",
  "function",
  "variable",
  "operator",
];

/** Visual Studio Dark+'s own palette, converted to HSL — the "vs-dark" profile's defaults. */
export const vsDarkColorScheme: EditorColorScheme = {
  background: { h: 0, s: 0, l: 12 },
  foreground: { h: 0, s: 0, l: 83 },
  selection: { h: 210, s: 60, l: 45 },
  cursor: { h: 0, s: 0, l: 83 },
  keyword: { h: 207, s: 68, l: 59 },
  controlKeyword: { h: 305, s: 35, l: 65 },
  string: { h: 15, s: 51, l: 64 },
  comment: { h: 99, s: 28, l: 47 },
  number: { h: 168, s: 51, l: 55 },
  type: { h: 168, s: 51, l: 55 },
  typeParameter: { h: 43, s: 75, l: 69 },
  macro: { h: 305, s: 35, l: 65 },
  function: { h: 60, s: 53, l: 76 },
  variable: { h: 201, s: 94, l: 80 },
  operator: { h: 0, s: 0, l: 83 },
};

/** The "classic" profile — plain CodeMirror defaults for everything except background/foreground/selection/cursor, which still need *some* value since every editor instance always applies one of these two schemes. */
export const classicColorScheme: EditorColorScheme = {
  background: { h: 220, s: 13, l: 18 },
  foreground: { h: 220, s: 14, l: 71 },
  selection: { h: 210, s: 60, l: 45 },
  cursor: { h: 220, s: 14, l: 71 },
  keyword: { h: 286, s: 60, l: 67 },
  controlKeyword: { h: 305, s: 38, l: 75 },
  string: { h: 95, s: 38, l: 62 },
  comment: { h: 220, s: 10, l: 45 },
  number: { h: 29, s: 54, l: 61 },
  type: { h: 39, s: 67, l: 69 },
  typeParameter: { h: 175, s: 54, l: 73 },
  macro: { h: 305, s: 35, l: 65 },
  function: { h: 207, s: 82, l: 66 },
  variable: { h: 0, s: 0, l: 83 },
  operator: { h: 187, s: 47, l: 55 },
};

/** The two profiles that ship as code (not stored anywhere) — every other profile a user sees is a custom one persisted in `localStorage`. */
export const builtInProfiles: readonly EditorColorProfile[] = [
  { id: "vs-dark", name: "VS Dark", builtIn: true, colors: vsDarkColorScheme },
  { id: "classic", name: "Classic (CodeMirror default)", builtIn: true, colors: classicColorScheme },
];

export function isBuiltInProfile(id: EditorThemeId): boolean {
  return builtInProfiles.some((p) => p.id === id);
}

export function colorSchemeFor(id: EditorThemeId): EditorColorScheme {
  return builtInProfiles.find((p) => p.id === id)?.colors ?? vsDarkColorScheme;
}
