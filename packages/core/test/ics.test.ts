import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { alarmTrigger, buildIcs, escapeText, foldLine, icsFileName } from "../src/ics.ts";
import { billItem, GOLDEN_NOW } from "./ics-golden.ts";

const golden = readFileSync(new URL("golden/brightwater.ics", import.meta.url), "utf8");

describe("AC6.6 calendar files", () => {
  it("AC6.6 matches the golden file byte for byte", () => {
    expect(buildIcs(billItem(), 3, GOLDEN_NOW)).toBe(golden);
  });

  it("AC6.6 uses CRLF line endings, an all-day event and the preset trigger", () => {
    expect(golden.split("\r\n").every((line) => !line.includes("\n"))).toBe(true);
    expect(golden).toContain("DTSTART;VALUE=DATE:20270114\r\n");
    expect(golden).toContain("DTEND;VALUE=DATE:20270115\r\n");
    expect(golden).toContain("TRIGGER:-P2DT15H\r\n");
  });

  it("AC6.6 triggers at 09:00 local time for every preset", () => {
    expect(alarmTrigger(0)).toBe("PT9H");
    expect(alarmTrigger(1)).toBe("-PT15H");
    expect(alarmTrigger(3)).toBe("-P2DT15H");
    expect(alarmTrigger(7)).toBe("-P6DT15H");
  });

  it("AC6.6 folds long lines at 75 octets without splitting UTF-8 sequences", () => {
    const line = `SUMMARY:${"Zahlung an Müller & Söhne · €".repeat(6)}`;
    const folded = foldLine(line);
    const encoder = new TextEncoder();
    for (const part of folded.split("\r\n")) {
      expect(encoder.encode(part).length).toBeLessThanOrEqual(75);
    }
    expect(folded.replace(/\r\n /g, "")).toBe(line);
    expect(folded).not.toContain("�");
  });

  it("AC6.6 escapes backslashes, semicolons, commas and newlines", () => {
    expect(escapeText("a\\b;c,d\ne")).toBe(String.raw`a\\b\;c\,d\ne`);
  });

  it("names the file after the title", () => {
    expect(icsFileName("Pay Lakeside Internet GmbH")).toBe("unpile-pay-lakeside-internet-gmbh.ics");
    expect(icsFileName("Zahnarzt: Müller")).toBe("unpile-zahnarzt-muller.ics");
  });

  it("returns null without a due date", () => {
    const item = billItem();
    const fields = { ...item.fields };
    delete fields.dueDate;
    expect(buildIcs({ ...item, fields }, 3, GOLDEN_NOW)).toBeNull();
  });
});
