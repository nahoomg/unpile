import type { Item } from "@unpile/core";
import { describe, expect, it } from "vitest";
import { groupItems } from "./groups.ts";

const TODAY = { y: 2026, m: 12, d: 20 };

function item(id: string, due: string | null, extra: Partial<Item> = {}): Item {
  return {
    id,
    kind: "pay",
    title: id,
    summary: "",
    fields:
      due === null
        ? {}
        : { dueDate: { value: due, quote: due, status: "verified", docId: "d", boxes: [] } },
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

describe("AC4.7 home groups", () => {
  it("AC4.7 groups open items by the local date", () => {
    const groups = groupItems(
      [
        item("late", "2026-12-19"),
        item("today", "2026-12-20"),
        item("sat", "2026-12-26"),
        item("next-week", "2026-12-27"),
        item("undated", null),
        item("paid", "2026-12-21", { state: "done", updatedAt: 5 }),
        item("gone", "2026-12-21", { state: "dismissed" }),
      ],
      TODAY,
    );
    expect(groups.overdue.map((i) => i.id)).toEqual(["late"]);
    expect(groups.thisWeek.map((i) => i.id)).toEqual(["today", "sat"]);
    expect(groups.later.map((i) => i.id)).toEqual(["next-week"]);
    expect(groups.noDate.map((i) => i.id)).toEqual(["undated"]);
    expect(groups.done.map((i) => i.id)).toEqual(["paid"]);
  });

  it("AC4.7 sorts by due date, then by when items arrived", () => {
    const groups = groupItems(
      [
        item("b", "2027-01-14", { createdAt: 2 }),
        item("a", "2027-01-14", { createdAt: 1 }),
        item("c", "2027-01-05", { createdAt: 3 }),
        item("old", "2027-02-01", { state: "done", updatedAt: 1 }),
        item("new", "2027-02-01", { state: "done", updatedAt: 9 }),
      ],
      TODAY,
    );
    expect(groups.later.map((i) => i.id)).toEqual(["c", "a", "b"]);
    expect(groups.done.map((i) => i.id)).toEqual(["new", "old"]);
  });
});
