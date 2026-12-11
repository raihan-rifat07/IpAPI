import { continents, countries, getEmojiFlag } from "countries-list";
import type { CountryInfo } from "./types";

interface CountryRow {
  name: string;
  native: string;
  phone: number[];
  continent: string;
  capital: string;
  currency: string[];
  languages: string[];
}

const displayNames = new Map<string, Intl.DisplayNames>();

function names(lang: string, type: "region" | "language" | "currency"): Intl.DisplayNames {
  const key = `${lang}:${type}`;
  let found = displayNames.get(key);
  if (!found) {
    try {
      found = new Intl.DisplayNames([lang, "en"], { type });
    } catch {
      found = new Intl.DisplayNames(["en"], { type });
    }
    displayNames.set(key, found);
  }
  return found;
}

export function regionName(code: string, lang = "en"): string | undefined {
  try {
    return names(lang, "region").of(code.toUpperCase()) ?? undefined;
  } catch {
    return undefined;
  }
}

export function languageName(code: string, lang = "en"): string {
  try {
    return names(lang, "language").of(code) ?? code;
  } catch {
    return code;
  }
}

function currencySymbol(code: string, lang: string): string {
  try {
    const part = new Intl.NumberFormat(lang, { style: "currency", currency: code, currencyDisplay: "narrowSymbol" })
      .formatToParts(0)
      .find((p) => p.type === "currency");
    return part?.value ?? code;
  } catch {
    return code;
  }
}

export function continentName(code: string | undefined): string | undefined {
  if (!code) return undefined;
  return (continents as Record<string, string>)[code.toUpperCase()];
}

export function countryInfo(code: string | undefined, lang = "en"): CountryInfo | undefined {
  if (!code) return undefined;
  const upper = code.toUpperCase();
  const row = (countries as Record<string, CountryRow>)[upper];
  if (!row) return undefined;
  const currencyCode = row.currency[0];
  let currencyName = currencyCode;
  if (currencyCode) {
    try {
      currencyName = names(lang, "currency").of(currencyCode) ?? currencyCode;
    } catch {
      currencyName = currencyCode;
    }
  }
  return {
    code: upper,
    name: regionName(upper, lang) ?? row.name,
    native: row.native,
    capital: row.capital || undefined,
    continent: continentName(row.continent),
    currency: currencyCode ? { code: currencyCode, name: currencyName, symbol: currencySymbol(currencyCode, lang) } : undefined,
    languages: row.languages.map((l) => ({ code: l, name: languageName(l, lang) })),
    callingCodes: row.phone.map((p) => `+${p}`),
    flagEmoji: getEmojiFlag(upper as Parameters<typeof getEmojiFlag>[0]),
  };
}

export function continentOf(countryCode: string | undefined): { code?: string; name?: string } {
  if (!countryCode) return {};
  const row = (countries as Record<string, CountryRow>)[countryCode.toUpperCase()];
  return row ? { code: row.continent, name: continentName(row.continent) } : {};
}
