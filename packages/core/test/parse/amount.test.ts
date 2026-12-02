import { describe, expect, it } from "vitest";
import { centsFromDecimal, parseAmounts, type AmountLocale } from "../../src/parse/amount.ts";

const TABLE: Array<[AmountLocale, string, number, string | null]> = [
  ["en", "Amount due: €84.20", 8420, "EUR"],
  ["en", "Total: €1,234.56", 123456, "EUR"],
  ["en", "1,234.56 EUR", 123456, "EUR"],
  ["en", "EUR 84.20", 8420, "EUR"],
  ["en", "£12", 1200, "GBP"],
  ["en", "$1,250", 125000, "USD"],
  ["en", "CHF 1’234.50", 123450, "CHF"],
  ["en", "Balance: 84.20", 8420, null],
  ["de", "Rechnungsbetrag: 39,99 €", 3999, "EUR"],
  ["de", "1.234,56 EUR", 123456, "EUR"],
  ["de", "€ 84,20", 8420, "EUR"],
  ["de", "84,– €", 8400, "EUR"],
  ["de", "1 234,56 €", 123456, "EUR"],
  ["de", "-84,20 €", -8420, "EUR"],
];

describe("AC4.3 amount parser", () => {
  for (const [locale, quote, cents, currency] of TABLE) {
    it(`AC4.3 ${locale} ${quote}`, () => {
      const amounts = parseAmounts(quote, locale);
      expect(amounts).toHaveLength(1);
      expect(amounts[0]).toMatchObject({ cents, currency });
    });
  }

  it("AC4.3 rejects 3 digits after the separator the locale doesn't group with", () => {
    expect(parseAmounts("1.234 EUR", "en")).toEqual([]);
    expect(parseAmounts("1,234 EUR", "de")).toEqual([]);
    expect(parseAmounts("1,234 EUR", "en")[0]?.cents).toBe(123400);
  });

  it("reports offsets that cover the marker and number", () => {
    const text = "Amount due: €84.20 now";
    const [m] = parseAmounts(text, "en");
    expect(text.slice(m?.start, m?.end)).toBe("€84.20");
  });

  it("doesn't read dates or IBAN digits as currency amounts", () => {
    const amounts = parseAmounts("15.12.2026 IBAN: IE29 AIBK 9311 5212 3456 78", "en");
    expect(amounts.filter((a) => a.currency !== null)).toEqual([]);
    expect(amounts.map((a) => a.cents)).not.toContain(1512);
  });

  it("converts model values to cents", () => {
    expect(centsFromDecimal("84.20")).toBe(8420);
    expect(centsFromDecimal("84.2")).toBeNull();
    expect(centsFromDecimal("1,234.56")).toBeNull();
  });
});
