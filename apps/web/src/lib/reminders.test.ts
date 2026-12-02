import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, deleteDatabase, updateSettings } from "./db.ts";
import { putItems } from "./items-store.ts";
import {
  dueReminder,
  dueReminderId,
  reuploadAllReminders,
  syncReminders,
  localReminders,
} from "./reminders.ts";
import type { Item } from "./types.ts";

const calls: Array<{ method: string; path: string }> = [];
let encryptions = 0;

vi.mock("./api.ts", async (original) => ({
  ...(await original<typeof import("./api.ts")>()),
  signedFetch: (method: string, path: string) => {
    calls.push({ method, path });
    return Promise.resolve(new Response(null, { status: 204 }));
  },
  serverNow: () => Promise.resolve(Math.floor(Date.now() / 1000)),
}));

vi.mock("./push.ts", () => ({
  encryptForThisDevice: () => {
    encryptions++;
    return Promise.resolve("ciphertext");
  },
}));

const NOW = Date.UTC(2026, 11, 20, 9);

function item(id: string, due: string, extra: Partial<Item> = {}): Item {
  return {
    id,
    kind: "pay",
    title: `Pay ${id}`,
    summary: "",
    fields: {
      payee: {
        value: "Lakeside Internet GmbH",
        quote: "x",
        status: "verified",
        docId: "d",
        boxes: [],
      },
      amount: {
        value: "39.99",
        currency: "EUR",
        quote: "x",
        status: "verified",
        docId: "d",
        boxes: [],
      },
      dueDate: { value: due, quote: due, status: "verified", docId: "d", boxes: [] },
      reference: { value: "RE-2026-1207", quote: "x", status: "verified", docId: "d", boxes: [] },
    },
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

beforeEach(async () => {
  vi.stubEnv("TZ", "Europe/Dublin");
  calls.length = 0;
  encryptions = 0;
  await deleteDatabase();
  await updateSettings({
    push: { endpoint: "https://fcm.googleapis.com/x", p256dh: "p", auth: "a" },
  });
});

describe("due reminders", () => {
  it("uses due-<itemId>-<N> IDs and 09:00 Dublin time, N days before", () => {
    const r = dueReminder(item("lake", "2027-01-05"), 3, NOW);
    expect(r?.id).toBe(dueReminderId("lake", 3));
    expect(r?.id).toBe("due-lake-3");
    expect(r?.sendAt).toBe(1798880400);
    expect(r?.payload).toEqual({
      v: 1,
      kind: "due",
      title: "Due in 3 days: Lakeside Internet GmbH",
      body: "€39.99 · ref RE-2026-1207",
      tag: "item-lake",
      itemId: "lake",
    });
    expect(dueReminder(item("lake", "2027-01-05"), 0, NOW)?.payload.title).toBe(
      "Due today: Lakeside Internet GmbH",
    );
    expect(dueReminder(item("past", "2026-12-21"), 3, NOW)).toBeNull();
  });

  it("creates automatic reminders and digests, and deletes them when an item is done", async () => {
    await putItems([item("lake", "2027-01-05")]);
    await syncReminders(NOW);
    expect((await localReminders()).map((r) => r.id).sort()).toEqual([
      "digest-2027-W01",
      "due-lake-3",
    ]);
    expect(
      calls
        .filter((c) => c.method === "PUT")
        .map((c) => c.path)
        .sort(),
    ).toEqual(["/api/reminders/digest-2027-W01", "/api/reminders/due-lake-3"]);

    calls.length = 0;
    await putItems([item("lake", "2027-01-05", { state: "done" })]);
    await syncReminders(NOW);
    expect(await localReminders()).toEqual([]);
    expect(
      calls
        .filter((c) => c.method === "DELETE")
        .map((c) => c.path)
        .sort(),
    ).toEqual(["/api/reminders/digest-2027-W01", "/api/reminders/due-lake-3"]);
  });

  it("recreates a reminder when the due date changes, and leaves unchanged ones alone", async () => {
    await putItems([item("lake", "2027-01-05")]);
    await syncReminders(NOW);
    calls.length = 0;
    await syncReminders(NOW);
    expect(calls).toEqual([]);
    await putItems([item("lake", "2027-01-12")]);
    await syncReminders(NOW);
    const due = (await localReminders()).find((r) => r.id === "due-lake-3");
    expect(due?.sendAt).toBe(Math.floor(new Date(2027, 0, 9, 9).getTime() / 1000));
    expect(calls.some((c) => c.method === "PUT" && c.path === "/api/reminders/due-lake-3")).toBe(
      true,
    );
  });

  it("re-encrypts every future reminder when the subscription changes", async () => {
    await putItems([item("lake", "2027-01-05"), item("bank", "2027-01-10")]);
    await syncReminders(NOW);
    const stored = (await localReminders()).length;
    calls.length = 0;
    encryptions = 0;
    await reuploadAllReminders();
    expect(encryptions).toBe(stored);
    expect(calls.filter((c) => c.method === "PUT")).toHaveLength(stored);
  });

  it("does nothing while notifications are off", async () => {
    await updateSettings({ push: null });
    await putItems([item("lake", "2027-01-05")]);
    await syncReminders(NOW);
    expect(await (await db()).getAll("reminders")).toEqual([]);
    expect(calls).toEqual([]);
  });
});
