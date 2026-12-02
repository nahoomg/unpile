import { describe, expect, it } from "vitest";
import { detectLocale, basicExtract } from "../src/basic.ts";
import { BRIGHTWATER_BILL, HARBOR_DENTAL, LAKESIDE_INVOICE } from "./letters.ts";

const TODAY = { y: 2026, m: 12, d: 20 };

describe("AC3.7 basic mode", () => {
  it("AC3.7 suggests the bill's amount, due date, IBAN and reference", () => {
    const result = basicExtract(BRIGHTWATER_BILL, TODAY);
    expect(result.language).toBe("en");
    expect(result.sender).toEqual({
      value: "Brightwater Utilities Ltd",
      quote: "Brightwater Utilities Ltd",
    });
    expect(result.actions).toEqual([
      {
        kind: "pay",
        title: "Pay Brightwater Utilities Ltd",
        amount: { value: "84.20", currency: "EUR", quote: "Amount due: €84.20" },
        dueDate: { value: "2027-01-14", quote: "Please pay by 14 January 2027." },
        iban: { value: "IE29AIBK93115212345678", quote: "IBAN: IE29 AIBK 9311 5212 3456 78" },
        reference: { value: "4471-0093", quote: "Reference: 4471-0093" },
      },
    ]);
  });

  it("reads the German letter with German keywords", () => {
    expect(detectLocale(LAKESIDE_INVOICE)).toBe("de");
    const [action] = basicExtract(LAKESIDE_INVOICE, TODAY).actions;
    expect(action).toEqual({
      kind: "pay",
      title: "Pay Lakeside Internet GmbH",
      amount: { value: "39.99", currency: "EUR", quote: "Rechnungsbetrag: 39,99 €" },
      dueDate: { value: "2027-01-05", quote: "Zahlbar bis: 05.01.2027" },
      iban: { value: "DE89370400440532013000", quote: "IBAN: DE89 3704 0044 0532 0130 00" },
      reference: { value: "RE-2026-1207", quote: "Verwendungszweck: RE-2026-1207" },
    });
  });

  it("falls back to the latest future date and the largest amount", () => {
    const text =
      "Acme Ltd\nFees €12.00 and €40.00\nMeeting 3 January 2027, closing 9 March 2027\nOld 1 June 2026";
    const [action] = basicExtract(text, TODAY).actions;
    expect(action?.amount?.value).toBe("40.00");
    expect(action?.dueDate?.value).toBe("2027-03-09");
  });

  it("makes an other-kind action when nothing payable is found", () => {
    const [action] = basicExtract(HARBOR_DENTAL, TODAY).actions;
    expect(action?.kind).toBe("other");
    expect(action?.title).toBe("From: Harbor Dental <reminders@harbor-dental.example>");
  });
});
