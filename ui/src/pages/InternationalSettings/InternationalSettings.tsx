import { SelectField } from "../../widgets/Form";
import { Label } from "../../widgets/Label";
import { SETTINGS_HISTORY, undoable } from "../../infra/history";
import { availableLocales, localeFollowsSystem, resolvedLocale, setLocale, useT } from "../../infra/i18n";
import "./InternationalSettings.css";

/** Every setting label on this page — pass as the section's `keywords` so the Settings window's search finds the page by any of them. */
export const internationalSettingsKeywords: readonly string[] = ["Language", "Locale"];

const SYSTEM = "";

/**
 * The Settings window's "International Settings" section (Visual Studio's
 * Environment > International Settings) — the UI language, out of every
 * locale with registered translations, or the system's. Switching applies
 * live, in every window.
 */
export function InternationalSettings() {
  const t = useT();
  const locales = availableLocales();
  const shown = resolvedLocale();
  // What "system" resolves to — the system language if translated, else English.
  const system = typeof navigator !== "undefined" ? navigator.language : "en";
  const systemName = (locales.find((l) => l.id === system) ?? locales.find((l) => l.id === system.split("-")[0]) ?? locales[0])?.name;

  return (
    <div className="sp-international-settings">
      <Label>{t("Language")}</Label>
      <SelectField className="sp-international-settings-select" aria-label={t("Language")} value={localeFollowsSystem() ? SYSTEM : shown}
        options={[{ value: SYSTEM, label: t("Same as system ({language})", { language: systemName }) }, ...locales.map((l) => ({ value: l.id, label: l.name }))]}
        onChange={(value) => undoable(SETTINGS_HISTORY, localeFollowsSystem() ? null : resolvedLocale(), value === SYSTEM ? null : value, setLocale)} />
      <span className="sp-international-settings-hint">{t("Languages without a translation fall back to English.")}</span>
    </div>
  );
}
