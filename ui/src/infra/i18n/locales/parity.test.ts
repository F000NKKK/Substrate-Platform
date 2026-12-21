/// <reference types="vite/client" />
import { describe, expect, it, vi } from "vitest";
import type { LocaleInfo, Messages } from "../i18n";

const catalogs = vi.hoisted(() => new Map<string, Messages>());
vi.mock("../i18n", () => ({
  registerTranslations(locale: LocaleInfo, entries: Messages) {
    catalogs.set(locale.id, { ...catalogs.get(locale.id), ...entries });
  },
}));

// Eagerly load every area, so adding a new catalog cannot silently bypass parity.
import.meta.glob(["./ru*.ts", "./zh*.ts"], { eager: true });

const placeholders = (text: string) => [...new Set(text.match(/\{[a-zA-Z_]\w*\}|\$/g) ?? [])].sort();

describe("platform locale parity", () => {
  it("keeps Russian and Simplified Chinese keys, plural shapes and placeholders in sync", () => {
    const ru = catalogs.get("ru")!;
    const zh = catalogs.get("zh-CN")!;
    expect(Object.keys(ru).length).toBeGreaterThan(500);
    expect(Object.keys(zh).sort()).toEqual(Object.keys(ru).sort());
    for (const [source, russian] of Object.entries(ru)) {
      const chinese = zh[source];
      expect(typeof chinese, source).toBe(typeof russian);
      for (const translated of [russian, chinese]) {
        const forms = typeof translated === "string" ? [translated] : Object.values(translated);
        if (typeof translated !== "string") expect(translated.other, source).toBeTruthy();
        for (const form of forms) {
          expect(form, source).toBeTruthy();
          expect(placeholders(form), source).toEqual(placeholders(source));
        }
      }
    }
  });
});
