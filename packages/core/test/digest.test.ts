import { describe, expect, it } from "vitest";
import { digestId, planDigests } from "../src/digest.ts";
import type { Item } from "../src/items.ts";

function item(id: string, due: string, extra: Partial<Item> = {}): Item {
  return {
    id,
    kind: "pay",
    title: id,
    summary: "",
    fields: { dueDate: { value: due, quote: due, status: "verified", docId: "d", boxes: [] } },
    state: "open",
    docIds: ["d"],
    history: [],
    mergeKey: null,
    senderKey: id,
    ibanWarning: null,
    mode: "ai",
    documentType: "bill",
    actionIndex: 0,
    noAction: false,
    createdAt: 0,
    updatedAt: 0,
    ...extra,
  };
}

// The e2e clock: Sunday 2026-12-20, 09:00 in Dublin (UTC in winter).
const NOW = new Date("2026-12-20T09:00:00Z");

describe("AC6.7 weekly digest planning", () => {
  it("AC6.7 plans one digest per ISO week with something due, for the next 4 weeks", () => {
    const items = [
      item("lakeside", "2027-01-05"),
      item("new-bank", "2027-01-10"),
      item("bill", "2027-01-14"),
      item("far", "2027-02-20"),
      item("paid", "2027-01-06", { state: "done" }),
    ];
    const weeks = planDigests(items, "sun18", NOW);
    expect(weeks.map((w) => w.id)).toEqual(["digest-2027-W01", "digest-2027-W02"]);
    const [w01] = weeks;
    expect(w01?.items.map((e) => e.item.id)).toEqual(["lakeside", "new-bank"]);
  });

  it("AC6.7 sends a Sunday digest the evening before, and a Monday one that morning", () => {
    const items = [item("lakeside", "2027-01-05")];
    if (process.env.TZ === "Europe/Dublin" || new Date(NOW).getTimezoneOffset() === 0) {
      expect(planDigests(items, "sun18", NOW)[0]?.sendAt).toBe(1798999200);
      expect(planDigests(items, "mon08", NOW)[0]?.sendAt).toBe(1799049600);
    }
    const sun = planDigests(items, "sun18", NOW)[0];
    const mon = planDigests(items, "mon08", NOW)[0];
    expect(new Date((sun?.sendAt ?? 0) * 1000).getDay()).toBe(0);
    expect(new Date((sun?.sendAt ?? 0) * 1000).getHours()).toBe(18);
    expect(new Date((mon?.sendAt ?? 0) * 1000).getDay()).toBe(1);
    expect(new Date((mon?.sendAt ?? 0) * 1000).getHours()).toBe(8);
  });

  it("skips empty weeks, past send times, and the off setting", () => {
    expect(planDigests([item("x", "2026-12-23")], "sun18", NOW)).toHaveLength(1);
    expect(planDigests([item("x", "2026-12-23")], "off", NOW)).toEqual([]);
    // On Sunday evening, this week's Sunday digest is already past.
    const late = new Date(2026, 11, 20, 19, 0);
    expect(planDigests([item("x", "2026-12-23")], "sun18", late)).toEqual([]);
    expect(planDigests([], "sun18", NOW)).toEqual([]);
  });

  it("uses ISO week numbers", () => {
    expect(digestId({ y: 2026, m: 12, d: 28 })).toBe("digest-2026-W53");
    expect(digestId({ y: 2027, m: 1, d: 4 })).toBe("digest-2027-W01");
  });
});
