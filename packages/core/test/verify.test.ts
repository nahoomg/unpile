import { describe, expect, it } from "vitest";
import { verifyField, type VerifyInput } from "../src/verify.ts";
import { BRIGHTWATER_BILL } from "./letters.ts";

const TODAY = { y: 2026, m: 12, d: 20 };

function verify(partial: Partial<VerifyInput> & Pick<VerifyInput, "kind" | "value" | "quote">) {
  return verifyField({ text: BRIGHTWATER_BILL, locale: "en", today: TODAY, ...partial });
}

describe("AC4.1 verifyField outcomes", () => {
  it("AC4.1 verified: every bill field", () => {
    const fields: Array<Parameters<typeof verify>[0]> = [
      { kind: "sender", value: "Brightwater Utilities Ltd", quote: "Brightwater Utilities Ltd" },
      { kind: "payee", value: "Brightwater Utilities Ltd", quote: "Brightwater Utilities Ltd" },
      { kind: "amount", value: "84.20", currency: "EUR", quote: "Amount due: €84.20" },
      { kind: "dueDate", value: "2027-01-14", quote: "Please pay by 14 January 2027." },
      { kind: "iban", value: "IE29AIBK93115212345678", quote: "IBAN: IE29 AIBK 9311 5212 3456 78" },
      { kind: "reference", value: "4471-0093", quote: "Reference: 4471-0093" },
    ];
    for (const field of fields) {
      const result = verify(field);
      expect(result, field.kind).toMatchObject({ status: "verified" });
      const [start, end] = result.span ?? [0, 0];
      expect(BRIGHTWATER_BILL.slice(start, end).toLowerCase()).toBe(field.quote.toLowerCase());
    }
  });

  it("AC4.1 quote_not_found", () => {
    expect(
      verify({ kind: "amount", value: "12.00", currency: "EUR", quote: "Late fee: €12.00 extra" }),
    ).toEqual({ status: "needs_check", reason: "quote_not_found" });
  });

  it("AC4.1 value_mismatch for each kind", () => {
    const cases: Array<Parameters<typeof verify>[0]> = [
      { kind: "amount", value: "84.21", currency: "EUR", quote: "Amount due: €84.20" },
      { kind: "amount", value: "84.20", currency: "GBP", quote: "Amount due: €84.20" },
      { kind: "dueDate", value: "2027-01-15", quote: "Please pay by 14 January 2027." },
      { kind: "iban", value: "IE29AIBK93115212345679", quote: "IBAN: IE29 AIBK 9311 5212 3456 78" },
      { kind: "reference", value: "4471-0094", quote: "Reference: 4471-0093" },
      { kind: "payee", value: "Riverside Water", quote: "Brightwater Utilities Ltd" },
    ];
    for (const field of cases) {
      expect(verify(field), `${field.kind} ${field.value}`).toMatchObject({
        status: "needs_check",
        reason: "value_mismatch",
      });
    }
  });

  it("AC4.1 value_mismatch when the quote shows no currency and the letter never mentions it", () => {
    const text = "Acme\nBalance: 84.20\n";
    expect(
      verifyField({
        kind: "amount",
        value: "84.20",
        currency: "USD",
        quote: "Balance: 84.20",
        text,
        locale: "en",
        today: TODAY,
      }),
    ).toMatchObject({ reason: "value_mismatch" });
    expect(
      verifyField({
        kind: "amount",
        value: "84.20",
        currency: "USD",
        quote: "Balance: 84.20",
        text: `${text}All amounts in USD.`,
        locale: "en",
        today: TODAY,
      }),
    ).toMatchObject({ status: "verified" });
  });

  it("AC4.1 ambiguous_date", () => {
    const text = "Acme Ltd\nPay before 03/04/2027 please";
    expect(
      verifyField({
        kind: "dueDate",
        value: "2027-04-03",
        quote: "Pay before 03/04/2027",
        text,
        locale: "en",
        today: TODAY,
      }),
    ).toMatchObject({ status: "needs_check", reason: "ambiguous_date" });
  });

  it("AC4.1 out_of_range for amounts and dates", () => {
    const text =
      "Acme Ltd\nTotal: ¥5000.00 or €2,000,000.00\nPay by 14 January 2031.\nOld: 1 March 2022.\nAncient: 1 March 2020.";
    expect(
      verifyField({
        kind: "amount",
        value: "2000000.00",
        currency: "EUR",
        quote: "€2,000,000.00",
        text,
        locale: "en",
        today: TODAY,
      }),
    ).toMatchObject({ reason: "out_of_range" });
    expect(
      verifyField({
        kind: "dueDate",
        value: "2031-01-14",
        quote: "Pay by 14 January 2031.",
        text,
        locale: "en",
        today: TODAY,
      }),
    ).toMatchObject({ reason: "out_of_range" });
    expect(
      verifyField({
        kind: "dueDate",
        value: "2022-03-01",
        quote: "Old: 1 March 2022.",
        text,
        locale: "en",
        today: TODAY,
      }),
    ).toMatchObject({ status: "verified" });
    expect(
      verifyField({
        kind: "dueDate",
        value: "2020-03-01",
        quote: "Ancient: 1 March 2020.",
        text,
        locale: "en",
        today: TODAY,
      }),
    ).toMatchObject({ reason: "out_of_range" });
    const negative = "Acme\nCredit: -84,20 €";
    expect(
      verifyField({
        kind: "amount",
        value: "-84.20",
        currency: "EUR",
        quote: "Credit: -84,20 €",
        text: negative,
        locale: "de",
        today: TODAY,
      }),
    ).toMatchObject({ reason: "out_of_range" });
  });

  it("AC4.1 bad_checksum", () => {
    const text = "Acme GmbH\nIBAN: DE89 3704 0044 0532 0130 01";
    expect(
      verifyField({
        kind: "iban",
        value: "DE89370400440532013001",
        quote: "IBAN: DE89 3704 0044 0532 0130 01",
        text,
        locale: "de",
        today: TODAY,
      }),
    ).toMatchObject({ status: "needs_check", reason: "bad_checksum" });
  });

  it("AC4.1 unparsable for each kind with a value", () => {
    const text = "Acme Ltd\nAmount: see enclosed table\nDue: soon\nIBAN: on request";
    const cases: Array<[VerifyInput["kind"], string, string]> = [
      ["amount", "84.20", "Amount: see enclosed table"],
      ["dueDate", "2027-01-14", "Due: soon"],
      ["iban", "IE29AIBK93115212345678", "IBAN: on request"],
    ];
    for (const [kind, value, quote] of cases) {
      expect(
        verifyField({ kind, value, currency: "EUR", quote, text, locale: "en", today: TODAY }),
        kind,
      ).toMatchObject({ status: "needs_check", reason: "unparsable" });
    }
  });

  it("parses the letter's characters, not the model's quote", () => {
    // The model "corrected" a digit while copying the quote; the letter says 84.70.
    const text = BRIGHTWATER_BILL.replace("€84.20", "€84.70");
    expect(
      verifyField({
        kind: "amount",
        value: "84.20",
        currency: "EUR",
        quote: "Amount due: €84.20",
        text,
        locale: "en",
        today: TODAY,
      }),
    ).toMatchObject({ status: "needs_check", reason: "value_mismatch" });
  });
});
