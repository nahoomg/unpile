import { describe, expect, it } from "vitest";
import { findQuote } from "../src/fuzzy.ts";
import { normalizeWithMap } from "../src/normalize.ts";
import { verifyField } from "../src/verify.ts";
import { BRIGHTWATER_BILL } from "./letters.ts";

const TODAY = { y: 2026, m: 12, d: 20 };

describe("normalization", () => {
  it("applies NFKC, lower case, whitespace runs and soft hyphens, keeping a map", () => {
    const input = "Ama­zon  ﬁle\n\tREF";
    const n = normalizeWithMap(input);
    expect(n.text).toBe("amazon file ref");
    expect(input.slice(n.starts[7], n.ends[8])).toBe("ﬁ");
    expect(n.starts).toHaveLength(n.text.length);
  });
});

describe("AC4.2 quote search", () => {
  it("AC4.2 accepts one OCR error in a long quote", () => {
    const quote = "Please pay by 14 Jan"; // 20 characters
    expect(quote).toHaveLength(20);
    const ocr = BRIGHTWATER_BILL.replace("Please pay by 14 January", "Pleese pay by 14 January");
    const found = findQuote(quote, ocr);
    expect(found).not.toBeNull();
    expect(found?.distance).toBe(1);
    expect(ocr.slice(found?.start, found?.end)).toBe("Pleese pay by 14 Jan");
  });

  it("AC4.2 rejects three OCR errors in a 20-character quote", () => {
    const ocr = BRIGHTWATER_BILL.replace("Please pay by 14 January", "Pleese pqy bv 14 January");
    expect(findQuote("Please pay by 14 Jan", ocr)).toBeNull();
  });

  it("AC4.2 needs an exact match for a 3-character quote", () => {
    expect(findQuote("BIC", BRIGHTWATER_BILL)).not.toBeNull();
    expect(findQuote("BIX", BRIGHTWATER_BILL)).toBeNull();
  });

  it("AC4.2 finds a quote one digit off, which then fails with value_mismatch", () => {
    const result = verifyField({
      kind: "amount",
      value: "84.29",
      currency: "EUR",
      quote: "Amount due: €84.29",
      text: BRIGHTWATER_BILL,
      locale: "en",
      today: TODAY,
    });
    expect(result.status).toBe("needs_check");
    expect(result.reason).toBe("value_mismatch");
    expect(result.span).toBeDefined();
  });

  it("matches across line breaks and case, and maps back to the original text", () => {
    const found = findQuote("pay by bank transfer: iban: ie29", BRIGHTWATER_BILL);
    expect(BRIGHTWATER_BILL.slice(found?.start, found?.end)).toBe(
      "Pay by bank transfer:\nIBAN: IE29",
    );
  });

  it("picks the earliest of equally good matches", () => {
    const text = "Reference: 4471-0093\nInvoice: 4471-0093";
    const found = findQuote("4471-0093", text);
    expect(found?.start).toBe(text.indexOf("4471-0093"));
  });
});
