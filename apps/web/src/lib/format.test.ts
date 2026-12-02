import { describe, expect, it } from "vitest";
import { copyValue, formatAmount, formatDue, historyText } from "./format.ts";

describe("formatting", () => {
  it("formats due dates as on the card, without commas", () => {
    expect(formatDue({ y: 2027, m: 1, d: 14 }, "en-IE")).toBe("Due Thu 14 Jan");
    expect(formatDue({ y: 2027, m: 1, d: 5 }, "en-GB")).toBe("Due Tue 5 Jan");
  });

  it("formats amounts with Intl", () => {
    expect(formatAmount("84.20", "EUR", "en-IE")).toBe("€84.20");
  });

  it("AC4.8 copies the IBAN without spaces, the reference as printed and the amount as 84.20", () => {
    const base = { quote: "", status: "verified" as const, docId: "d", boxes: [] };
    expect(copyValue("iban", { ...base, value: "IE29 AIBK 9311 5212 3456 78" })).toBe(
      "IE29AIBK93115212345678",
    );
    expect(copyValue("reference", { ...base, value: "4471-0093" })).toBe("4471-0093");
    expect(copyValue("amount", { ...base, value: "84.20", currency: "EUR" })).toBe("84.20");
  });

  it("writes history entries in plain words", () => {
    expect(
      historyText({ at: 0, kind: "due_changed", from: "2027-01-14", to: "2027-01-28" }, "en-IE"),
    ).toBe("Due date changed from 14 Jan to 28 Jan");
  });
});
