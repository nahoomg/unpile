import { describe, expect, it } from "vitest";
import { formatIsoDate } from "../../src/civil-date.ts";
import { parseDates } from "../../src/parse/date.ts";

const TABLE: Array<[string, string[]]> = [
  ["Please pay by 14 January 2027.", ["2027-01-14"]],
  ["January 14, 2027", ["2027-01-14"]],
  ["14th Jan 2027", ["2027-01-14"]],
  ["2027-01-14", ["2027-01-14"]],
  ["14/01/2027", ["2027-01-14"]],
  ["03/04/2027", ["2027-04-03", "2027-03-04"]],
  ["Zahlbar bis: 05.01.2027", ["2027-01-05"]],
  ["14. Januar 2027", ["2027-01-14"]],
  ["5.1.27", ["2027-01-05"]],
  ["3. März 2027", ["2027-03-03"]],
];

describe("AC4.3 date parser", () => {
  for (const [quote, expected] of TABLE) {
    it(`AC4.3 ${quote}`, () => {
      const dates = parseDates(quote);
      expect(dates).toHaveLength(1);
      expect(dates[0]?.dates.map(formatIsoDate)).toEqual(expected);
    });
  }

  it("AC4.3 31.02.2027 is no match", () => {
    expect(parseDates("31.02.2027")).toEqual([]);
  });

  it("knows every month name form", () => {
    const forms = [
      "14 Jan. 2027",
      "Jan 14 2027",
      "14. Jan. 2027",
      "14 Jänner 2027",
      "3 Maerz 2027",
      "3 Mär 2027",
      "1 Mai 2027",
      "1 Sept 2027",
      "1. Okt. 2027",
      "1. Dez 2027",
      "May 2nd 2027",
    ];
    for (const form of forms) expect(parseDates(form), form).toHaveLength(1);
  });

  it("reads US order when the second number is over 12", () => {
    expect(parseDates("01/14/2027")[0]?.dates.map(formatIsoDate)).toEqual(["2027-01-14"]);
  });

  it("returns offsets for each date in a longer text", () => {
    const text = "Invoice date: 15 December 2026\nPlease pay by 14 January 2027.";
    const dates = parseDates(text);
    expect(dates.map((d) => text.slice(d.start, d.end))).toEqual([
      "15 December 2026",
      "14 January 2027",
    ]);
  });
});
