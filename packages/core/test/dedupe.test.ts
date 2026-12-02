import { describe, expect, it } from "vitest";
import { addItems, ibanWarningFor, mergeItems } from "../src/dedupe.ts";
import { buildItems, type Item } from "../src/items.ts";
import { parseExtraction } from "../src/validate.ts";
import { FIXTURES } from "./fixtures.ts";
import { fakeSpans } from "./spans.ts";

const TODAY = { y: 2026, m: 12, d: 20 };
let next = 0;

function itemsFor(name: string, now: number): { items: Item[]; type: Item["documentType"] } {
  const fixture = FIXTURES.find((f) => f.name === name);
  if (fixture === undefined) throw new Error(name);
  const parsed = parseExtraction(fixture.file.result);
  if (!parsed.ok) throw new Error(parsed.error);
  const items = buildItems({
    result: parsed.value,
    docId: `doc-${name}`,
    text: fixture.text,
    spans: fakeSpans(fixture.text),
    mode: "ai",
    locale: "en",
    today: TODAY,
    now,
    newId: () => `item-${++next}`,
  });
  return { items, type: parsed.value.documentType };
}

describe("merging follow-up letters", () => {
  it("AC4.5 merges the reminder into the bill with the later due date and a history entry", () => {
    const bill = itemsFor("brightwater-bill", 1000);
    const reminder = itemsFor("brightwater-reminder", 2000);
    let list = addItems([], bill.items, bill.type, 1000).items;
    const result = addItems(list, reminder.items, reminder.type, 2000);
    list = result.items;
    expect(list).toHaveLength(1);
    const [item] = list;
    expect(item?.id).toBe(bill.items[0]?.id);
    expect(item?.docIds).toEqual(["doc-brightwater-bill", "doc-brightwater-reminder"]);
    expect(item?.fields.dueDate?.value).toBe("2027-01-28");
    expect(item?.history).toContainEqual({
      at: 2000,
      kind: "due_changed",
      from: "2027-01-14",
      to: "2027-01-28",
    });
    expect(item?.fields.amount?.value).toBe("84.20");
    expect(item?.history.some((h) => h.kind === "amount_changed")).toBe(false);
  });

  it("AC4.6 keeps the new-bank letter separate and warns about the earlier IBAN ending 5678", () => {
    const bill = itemsFor("brightwater-bill", 1000);
    const newBank = itemsFor("brightwater-new-bank", 3000);
    const list = addItems(
      addItems([], bill.items, bill.type, 1000).items,
      newBank.items,
      newBank.type,
      3000,
    ).items;
    expect(list).toHaveLength(2);
    expect(list[0]?.ibanWarning).toBeNull();
    expect(list[1]?.ibanWarning).toEqual({ previousLast4: "5678", dismissed: false });
  });

  it("doesn't warn when the earlier IBAN wasn't trusted", () => {
    const bill = itemsFor("brightwater-bill", 1000);
    const first = bill.items[0];
    if (first?.fields.iban === undefined) throw new Error("no iban");
    const untrusted: Item = {
      ...first,
      fields: { ...first.fields, iban: { ...first.fields.iban, status: "suggested" } },
    };
    const newBank = itemsFor("brightwater-new-bank", 3000);
    const item = newBank.items[0];
    if (item === undefined) throw new Error("no item");
    expect(ibanWarningFor(item, [untrusted])).toBeNull();
  });

  it("reopens a done item when a payment reminder arrives", () => {
    const bill = itemsFor("brightwater-bill", 1000);
    const done = { ...(bill.items[0] as Item), state: "done" as const };
    const reminder = itemsFor("brightwater-reminder", 2000);
    const merged = mergeItems(done, reminder.items[0] as Item, "payment_reminder", 2000);
    expect(merged.state).toBe("open");
    expect(merged.history.at(-1)).toEqual({ at: 2000, kind: "reopened" });
    const stillDone = mergeItems(done, reminder.items[0] as Item, "bill", 2000);
    expect(stillDone.state).toBe("done");
  });

  it("records an amount change", () => {
    const bill = itemsFor("brightwater-bill", 1000);
    const base = bill.items[0] as Item;
    const changed: Item = {
      ...base,
      id: "other",
      docIds: ["doc-x"],
      fields: {
        ...base.fields,
        amount: {
          ...(base.fields.amount as NonNullable<Item["fields"]["amount"]>),
          value: "90.00",
        },
      },
    };
    const merged = mergeItems(base, changed, "bill", 5000);
    expect(merged.fields.amount?.value).toBe("90.00");
    expect(merged.history).toContainEqual({
      at: 5000,
      kind: "amount_changed",
      from: "84.20 EUR",
      to: "90.00 EUR",
    });
  });
});
