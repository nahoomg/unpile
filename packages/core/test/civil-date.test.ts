import { describe, expect, it } from "vitest";
import {
  addDays,
  daysBetween,
  formatIsoDate,
  isoWeek,
  parseIsoDate,
  startOfIsoWeek,
  weekday,
} from "../src/civil-date.ts";

describe("CivilDate", () => {
  it("parses and formats ISO dates without Date", () => {
    expect(parseIsoDate("2027-01-14")).toEqual({ y: 2027, m: 1, d: 14 });
    expect(parseIsoDate("2027-02-29")).toBeNull();
    expect(parseIsoDate("2027-1-14")).toBeNull();
    expect(formatIsoDate({ y: 2027, m: 1, d: 5 })).toBe("2027-01-05");
  });

  it("does day arithmetic across months and years", () => {
    expect(addDays({ y: 2026, m: 12, d: 31 }, 1)).toEqual({ y: 2027, m: 1, d: 1 });
    expect(daysBetween({ y: 2026, m: 12, d: 20 }, { y: 2027, m: 1, d: 14 })).toBe(25);
  });

  it("knows weekdays and ISO weeks", () => {
    expect(weekday({ y: 2027, m: 1, d: 14 })).toBe(4);
    expect(isoWeek({ y: 2027, m: 1, d: 3 })).toEqual({ year: 2026, week: 53 });
    expect(isoWeek({ y: 2027, m: 1, d: 4 })).toEqual({ year: 2027, week: 1 });
    expect(startOfIsoWeek({ y: 2027, m: 1, d: 7 })).toEqual({ y: 2027, m: 1, d: 4 });
  });
});
