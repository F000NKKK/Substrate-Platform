import { CheckField, NumberField } from "../../widgets/Form";
import { Label } from "../../widgets/Label";
import { TextField } from "../../widgets/TextField";
import { Button } from "../../widgets/Button";
import { useTheme } from "../../infra/theme";
import { useT } from "../../infra/i18n";
import "./EditorSettings.css";

const LABELS = {
  fontFamily: "Font Family",
  fontSize: "Font Size",
  tabSize: "Tab Size",
  wordWrap: "Word Wrap",
  formatOnSave: "Format on Save",
  formatOnType: "Format on Type",
} as const;

/** Every setting label on this page (English; the Settings window's search also matches their translations) — pass as the section's `keywords` so the Settings window's search finds the page by any of them. */
export const editorSettingsKeywords: readonly string[] = Object.values(LABELS);

/** The Settings window's "Editor" section — font, tab size and word wrap for every code editor, applied live (see `ThemeContextValue.editorPreferences`). */
export function EditorSettings() {
  const t = useT();
  const { editorPreferences: prefs, setEditorPreferences, resetEditorPreferences } = useTheme();

  return (
    <div className="sp-editor-settings">
      <Label>{t(LABELS.fontFamily)}</Label>
      <TextField
        aria-label={t(LABELS.fontFamily)}
        value={prefs.fontFamily}
        placeholder={t('Default monospace — or e.g. "JetBrains Mono", monospace')}
        onChange={(e) => setEditorPreferences({ fontFamily: e.target.value })}
      />

      <Label>{t(LABELS.fontSize)}</Label>
      <NumberField aria-label={t(LABELS.fontSize)} value={prefs.fontSize} integer min={8} max={40} onChange={(fontSize) => setEditorPreferences({ fontSize })} />

      <Label>{t(LABELS.tabSize)}</Label>
      <NumberField aria-label={t(LABELS.tabSize)} value={prefs.tabSize} integer min={1} max={16} onChange={(tabSize) => setEditorPreferences({ tabSize })} />

      <CheckField checked={prefs.wordWrap} onChange={(wordWrap) => setEditorPreferences({ wordWrap })} label={t(LABELS.wordWrap)} />
      <CheckField checked={prefs.formatOnSave} onChange={(formatOnSave) => setEditorPreferences({ formatOnSave })} label={t(LABELS.formatOnSave)} />
      <CheckField checked={prefs.formatOnType} onChange={(formatOnType) => setEditorPreferences({ formatOnType })} label={t(LABELS.formatOnType)} />

      <div className="sp-editor-settings-divider" />
      <div>
        <Button variant="ghost" onClick={resetEditorPreferences}>
          {t("Reset to Defaults")}
        </Button>
      </div>
    </div>
  );
}
