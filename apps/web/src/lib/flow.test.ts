import type { ExtractResponse } from "@unpile/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import bill from "../../../../fixtures/model/brightwater-bill.json";
import { BRIGHTWATER_BILL } from "../../../../packages/core/test/letters.ts";
import { ApiError } from "./api.ts";
import { db, deleteDatabase, updateSettings } from "./db.ts";
import {
  confirmField,
  markDone,
  processDocument,
  processOutbox,
  type FlowEnv,
  type FlowHooks,
} from "./flow.ts";
import { listItems } from "./items-store.ts";
import { assembleText } from "./reading/text.ts";
import { saveDocument } from "./store.ts";
import type { DocumentRecord, PageText } from "./types.ts";

const NOW = Date.UTC(2026, 11, 20, 9);

function pageOf(text: string): PageText {
  return {
    width: 1240,
    height: 1754,
    lines: text.split("\n").map((line, y) => ({
      text: line,
      words: [...line.matchAll(/\S+/g)].map((m) => ({
        text: m[0],
        box: [m.index / 100, y / 40, (m.index + m[0].length) / 100, (y + 0.8) / 40] as [
          number,
          number,
          number,
          number,
        ],
      })),
    })),
  };
}

async function storedDoc(id = "doc-1"): Promise<DocumentRecord> {
  const pages = [pageOf(BRIGHTWATER_BILL)];
  const { text, spans, truncated } = assembleText(pages);
  const doc: DocumentRecord = {
    id,
    source: "file",
    receivedAt: NOW,
    name: "brightwater-bill.pdf",
    pages,
    text,
    truncated,
    spans,
    hasImages: false,
    mode: null,
    email: null,
    result: null,
  };
  await saveDocument(doc, []);
  return doc;
}

function makeEnv(extract: FlowEnv["extract"]) {
  const removed: string[] = [];
  let now = NOW;
  const env: FlowEnv = {
    extract,
    ensureIdentity: vi.fn(() => Promise.resolve({})),
    removeReminder: (id) => {
      removed.push(id);
      return Promise.resolve();
    },
    reminderIdsFor: (itemId) => Promise.resolve([`due-${itemId}-3`, `due-${itemId}-1`]),
    persist: vi.fn(() => Promise.resolve()),
    now: () => now,
    online: () => true,
  };
  return {
    env,
    removed,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

function makeHooks() {
  const notices: Array<string | null> = [];
  const hooks: FlowHooks = {
    progress: () => undefined,
    failed: () => undefined,
    changed: () => undefined,
    notice: (n) => {
      notices.push(n);
    },
  };
  return { hooks, notices };
}

const okExtract = (): FlowEnv["extract"] =>
  vi.fn(() =>
    Promise.resolve({
      result: bill.result,
      usage: { inputTokens: 0, outputTokens: 0 },
    } as ExtractResponse),
  );

beforeEach(async () => {
  await deleteDatabase();
});

describe("the reading flow", () => {
  it("AC1.2 registers on the first own letter, then builds checked items", async () => {
    const extract = okExtract();
    const { env } = makeEnv(extract);
    await processDocument(await storedDoc(), makeHooks().hooks, env);
    expect(env.ensureIdentity).toHaveBeenCalledTimes(1);
    expect(extract).toHaveBeenCalledWith(BRIGHTWATER_BILL, "en", "file");
    const [item] = await listItems();
    expect(item?.mode).toBe("ai");
    for (const key of ["payee", "amount", "dueDate", "iban", "reference"] as const) {
      expect(item?.fields[key]?.status, key).toBe("verified");
    }
    expect(env.persist).toHaveBeenCalledTimes(1);
  });

  it("AC3.5 reads in basic mode on 503 and keeps the letter in the outbox", async () => {
    const { env } = makeEnv(() => Promise.reject(new ApiError("budget_exhausted", 503)));
    const { hooks, notices } = makeHooks();
    await processDocument(await storedDoc(), hooks, env);
    const [item] = await listItems();
    expect(item?.mode).toBe("basic");
    expect(item?.fields.amount).toMatchObject({ value: "84.20", status: "suggested" });
    expect(await (await db()).getAll("outbox")).toMatchObject([{ docId: "doc-1", attempts: 0 }]);
    expect(notices).toContain("ai_paused");
  });

  it("AC3.5 a retry replaces basic fields with checked ones and keeps confirmations", async () => {
    let fail = true;
    const extract: FlowEnv["extract"] = () =>
      fail
        ? Promise.reject(new ApiError("model_unavailable", 503))
        : Promise.resolve({
            result: bill.result,
            usage: { inputTokens: 0, outputTokens: 0 },
          } as ExtractResponse);
    const { env, advance } = makeEnv(extract);
    const { hooks } = makeHooks();
    await processDocument(await storedDoc(), hooks, env);
    const [basic] = await listItems();
    if (basic === undefined) throw new Error("no item");
    await confirmField(basic, "reference", env);

    await processOutbox(hooks, env);
    expect((await listItems())[0]?.mode).toBe("basic");

    fail = false;
    advance(15 * 60_000);
    await processOutbox(hooks, env);
    const [upgraded] = await listItems();
    expect(upgraded?.id).toBe(basic.id);
    expect(upgraded?.mode).toBe("ai");
    expect(upgraded?.fields.amount?.status).toBe("verified");
    expect(upgraded?.fields.reference?.status).toBe("confirmed");
    expect(await (await db()).getAll("outbox")).toEqual([]);
  });

  it("AC7.6 retries a letter read offline as soon as the device is back online", async () => {
    let online = false;
    const extract = okExtract();
    const { env } = makeEnv(extract);
    env.online = () => online;
    const { hooks, notices } = makeHooks();
    await processDocument(await storedDoc(), hooks, env);
    expect(notices).toContain("offline");
    expect((await listItems())[0]?.mode).toBe("basic");
    online = true;
    await processOutbox(hooks, env);
    expect((await listItems())[0]?.mode).toBe("ai");
    expect(extract).toHaveBeenCalledTimes(1);
  });

  it("AC3.8 makes no API call in private mode", async () => {
    await updateSettings({ privateMode: true });
    const extract = okExtract();
    const { env } = makeEnv(extract);
    await processDocument(await storedDoc(), makeHooks().hooks, env);
    expect(extract).not.toHaveBeenCalled();
    expect(env.ensureIdentity).not.toHaveBeenCalled();
    const [item] = await listItems();
    expect(item?.mode).toBe("basic");
    expect(Object.values(item?.fields ?? {}).every((f) => f.status === "suggested")).toBe(true);
  });

  it("AC4.7 Mark done deletes the item's reminders on the server", async () => {
    const { env, removed } = makeEnv(okExtract());
    await processDocument(await storedDoc(), makeHooks().hooks, env);
    const [item] = await listItems();
    if (item === undefined) throw new Error("no item");
    const done = await markDone(item, env);
    expect(done.state).toBe("done");
    expect(removed).toEqual([`due-${item.id}-3`, `due-${item.id}-1`]);
    expect((await listItems())[0]?.state).toBe("done");
  });

  it("uses the saved reading for the sample, without the API or an identity", async () => {
    const extract = okExtract();
    const { env } = makeEnv(extract);
    const doc = { ...(await storedDoc("sample-1")), source: "sample" as const };
    await saveDocument(doc, []);
    await processDocument(doc, makeHooks().hooks, env);
    expect(extract).not.toHaveBeenCalled();
    expect(env.ensureIdentity).not.toHaveBeenCalled();
    const [item] = await listItems();
    expect(item?.mode).toBe("sample");
    expect(item?.fields.iban?.status).toBe("verified");
  });
});
