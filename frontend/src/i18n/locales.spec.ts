import { describe, it, expect } from "vitest";
import en from "./locales/en.json";
import am from "./locales/am.json";

function keysOf(locale: Record<string, string>): string[] {
  return Object.keys(locale).sort();
}

describe("i18n locales", () => {
  it("English and Amharic expose the same translation keys", () => {
    const enKeys = keysOf(en);
    const amKeys = keysOf(am);

    const missingInAmharic = enKeys.filter((key) => !amKeys.includes(key));
    const missingInEnglish = amKeys.filter((key) => !enKeys.includes(key));

    expect(missingInAmharic).toEqual([]);
    expect(missingInEnglish).toEqual([]);
    expect(enKeys.length).toBeGreaterThan(0);
  });

  it("no translation value is blank", () => {
    for (const [localeName, locale] of Object.entries({ en, am })) {
      for (const [key, value] of Object.entries(locale)) {
        expect(value, `${localeName}.${key} must not be blank`).toBeTruthy();
      }
    }
  });
});
