// The reading flow (SPEC §5, §6): read a letter on the device, extract its actions with the AI
// or basic mode, check every field, and merge the items into the list. Failures fall back to
// basic mode and leave the letter in the outbox to try again.

import {
  addItems,
  basicExtract,
  buildItems,
  detectLocale,
  localDate,
  mergeKeyOf,
  type CivilDate,
  type ExtractResponse,
  type ExtractSource,
  type Extraction,
  type Item,
  type ItemFieldKey,
  type ItemMode,
  type Locale,
} from "@unpile/core";
import sampleReading from "../sample/brightwater-bill.reading.json";
import { ApiError } from "./api.ts";
import { db, getSettings, type Settings } from "./db.ts";
import { listItems, putItems, removeItem } from "./items-store.ts";
import { ReadingError } from "./reading/errors.ts";
import { readFiles, type ReadProgress } from "./reading/pipeline.ts";
import { deleteDocument, getDocument, putDocument, saveDocument } from "./store.ts";
import { fmt, S } from "./strings.ts";
import type { DocumentRecord, DocumentSource, OutboxEntry } from "./types.ts";

export interface Failure {
  id: string;
  files: File[];
  source: DocumentSource;
  message: string;
  /** Set for forwarded mail that couldn't be imported; it stays on the server. */
  mailId?: string;
}

export type Notice = "ai_paused" | "offline";

export interface FlowHooks {
  progress: (text: string | null, pct: number) => void;
  failed: (failure: Failure) => void;
  changed: () => void;
  notice: (notice: Notice | null) => void;
}

/** Everything the flow needs from outside, so tests can replace it. */
export interface FlowEnv {
  extract: (text: string, locale: Locale, source: ExtractSource) => Promise<ExtractResponse>;
  ensureIdentity: () => Promise<unknown>;
  removeReminder: (id: string) => Promise<void>;
  reminderIdsFor: (itemId: string) => Promise<string[]>;
  persist: () => Promise<void>;
  now: () => number;
  online: () => boolean;
}

export const OUTBOX_RETRY_MS = 15 * 60_000;
export const OUTBOX_MAX_ATTEMPTS = 5;

/** API answers that mean "try again later", so the letter goes to the outbox. */
const RETRYABLE = new Set([
  "budget_exhausted",
  "model_unavailable",
  "model_bad_output",
  "device_quota",
  "network",
  "offline",
]);

export function readingMessage(err: unknown): string {
  if (err instanceof ReadingError) {
    switch (err.code) {
      case "too_large":
        return S.tooLarge;
      case "too_many_pages":
        return S.tooManyPages;
      case "unsupported":
        return S.unsupported;
      case "cant_decode":
        return S.cantDecode;
      case "cant_open_pdf":
        return S.cantOpenPdf;
      case "nothing_read":
        return S.readFailed;
    }
  }
  return S.readFailed;
}

export function progressText(p: ReadProgress): string {
  return fmt(S.reading, { n: p.page, total: p.total, pct: p.pct });
}

function today(env: FlowEnv): CivilDate {
  return localDate(new Date(env.now()));
}

function localeFor(settings: Settings, text: string): Locale {
  if (settings.ocrLangs === "eng") return "en";
  if (settings.ocrLangs === "deu") return "de";
  return detectLocale(text);
}

function itemsFrom(doc: DocumentRecord, result: Extraction, mode: ItemMode, env: FlowEnv): Item[] {
  return buildItems({
    result,
    docId: doc.id,
    text: doc.text,
    spans: doc.spans,
    mode,
    locale: mode === "basic" ? detectLocale(doc.text) : result.language === "de" ? "de" : "en",
    today: today(env),
    now: env.now(),
    newId: () => crypto.randomUUID(),
  });
}

/** A letter that failed only because the device was offline retries as soon as it's back. */
async function addToOutbox(docId: string, env: FlowEnv, retryNow: boolean): Promise<void> {
  const entry: OutboxEntry = {
    docId,
    attempts: 0,
    nextTryAt: retryNow ? env.now() : env.now() + OUTBOX_RETRY_MS,
  };
  await (await db()).put("outbox", entry);
}

async function saveNewItems(
  items: Item[],
  documentType: Extraction["documentType"],
  env: FlowEnv,
): Promise<void> {
  const existing = await listItems();
  const { changed } = addItems(existing, items, documentType, env.now());
  await putItems(changed);
  if (existing.length === 0 && changed.length > 0) await env.persist().catch(() => undefined);
}

/** Turns a stored document into items. */
export async function processDocument(
  doc: DocumentRecord,
  hooks: FlowHooks,
  env: FlowEnv,
): Promise<void> {
  const settings = await getSettings();
  let result: Extraction;
  let mode: ItemMode;
  if (doc.source === "sample") {
    result = sampleReading as Extraction;
    mode = "sample";
  } else if (settings.privateMode) {
    result = basicExtract(doc.text, today(env));
    mode = "basic";
  } else {
    hooks.progress(S.understanding, 100);
    try {
      if (!env.online()) throw new ApiError("offline", 0);
      await env.ensureIdentity();
      const res = await env.extract(doc.text, localeFor(settings, doc.text), doc.source);
      result = res.result;
      mode = "ai";
      hooks.notice(null);
    } catch (err) {
      const code = err instanceof ApiError ? err.code : "network";
      result = basicExtract(doc.text, today(env));
      mode = "basic";
      const offline = code === "offline" || code === "network";
      if (RETRYABLE.has(code)) await addToOutbox(doc.id, env, offline);
      hooks.notice(offline ? "offline" : "ai_paused");
    }
  }
  hooks.progress(S.checking, 100);
  await putDocument({ ...doc, mode, result });
  await saveNewItems(itemsFrom(doc, result, mode, env), result.documentType, env);
  hooks.changed();
}

/** Reads one letter (1–10 photos, or one PDF), stores it, and turns it into items. */
export async function addLetter(
  files: File[],
  source: DocumentSource,
  hooks: FlowHooks,
  env: FlowEnv,
): Promise<string | null> {
  hooks.progress(progressText({ page: 1, total: Math.max(1, files.length), pct: 0 }), 0);
  try {
    const settings = await getSettings();
    const { doc, images } = await readFiles(files, {
      source,
      langs: source === "sample" ? "eng" : settings.ocrLangs,
      onProgress: (p) => {
        hooks.progress(progressText(p), p.pct);
      },
    });
    if (doc.text.trim() === "") throw new ReadingError("nothing_read");
    await saveDocument(doc, images);
    await processDocument(doc, hooks, env);
    return doc.id;
  } catch (err) {
    hooks.failed({ id: crypto.randomUUID(), files, source, message: readingMessage(err) });
    return null;
  } finally {
    hooks.progress(null, 0);
  }
}

/** Replaces a document's basic-mode items with checked ones, keeping what the user confirmed. */
async function upgradeItems(doc: DocumentRecord, result: Extraction, env: FlowEnv): Promise<void> {
  const fresh = itemsFrom(doc, result, "ai", env);
  const all = await listItems();
  const old = all.filter((i) => i.mode === "basic" && i.docIds[0] === doc.id);
  const updated: Item[] = [];
  for (const item of fresh) {
    const previous = old.find((o) => o.actionIndex === item.actionIndex);
    if (previous === undefined) {
      updated.push(item);
      continue;
    }
    const fields = { ...item.fields };
    for (const key of Object.keys(previous.fields) as ItemFieldKey[]) {
      const kept = previous.fields[key];
      if (kept !== undefined && (kept.status === "confirmed" || kept.status === "edited")) {
        fields[key] = kept;
      }
    }
    const merged: Item = {
      ...item,
      id: previous.id,
      state: previous.state,
      history: previous.history,
      createdAt: previous.createdAt,
      ibanWarning: previous.ibanWarning ?? item.ibanWarning,
      fields,
      updatedAt: env.now(),
    };
    merged.mergeKey = mergeKeyOf(merged);
    updated.push(merged);
  }
  await putItems(updated);
}

let outboxRunning = false;

/** Retries letters waiting for AI extraction: on start, on `online` and on focus. */
export async function processOutbox(hooks: FlowHooks, env: FlowEnv): Promise<void> {
  if (outboxRunning || !env.online()) return;
  outboxRunning = true;
  try {
    const store = (await db()).transaction("outbox").store;
    const entries = (await store.getAll()).filter((e) => e.nextTryAt <= env.now());
    for (const entry of entries) {
      const doc = await getDocument(entry.docId);
      if (doc === null) {
        await (await db()).delete("outbox", entry.docId);
        continue;
      }
      const settings = await getSettings();
      try {
        await env.ensureIdentity();
        const res = await env.extract(doc.text, localeFor(settings, doc.text), doc.source);
        await putDocument({ ...doc, mode: "ai", result: res.result });
        await upgradeItems(doc, res.result, env);
        await (await db()).delete("outbox", entry.docId);
        hooks.notice(null);
        hooks.changed();
      } catch {
        const attempts = entry.attempts + 1;
        if (attempts >= OUTBOX_MAX_ATTEMPTS) {
          await (await db()).delete("outbox", entry.docId);
        } else {
          await (
            await db()
          ).put("outbox", {
            ...entry,
            attempts,
            nextTryAt: env.now() + OUTBOX_RETRY_MS,
          });
        }
      }
    }
  } finally {
    outboxRunning = false;
  }
}

/** Deletes the item's due reminders, locally and on the server. */
async function clearReminders(itemId: string, env: FlowEnv): Promise<void> {
  for (const id of await env.reminderIdsFor(itemId)) await env.removeReminder(id);
}

export async function markDone(item: Item, env: FlowEnv): Promise<Item> {
  const done: Item = { ...item, state: "done", updatedAt: env.now() };
  await putItems([done]);
  await clearReminders(item.id, env);
  return done;
}

export async function reopen(item: Item, env: FlowEnv): Promise<Item> {
  const open: Item = { ...item, state: "open", updatedAt: env.now() };
  await putItems([open]);
  return open;
}

/** Deletes an item, its reminders, and letters no other item refers to. */
export async function deleteItem(item: Item, env: FlowEnv): Promise<void> {
  await clearReminders(item.id, env);
  await removeItem(item.id);
  const rest = await listItems();
  for (const docId of item.docIds) {
    if (!rest.some((other) => other.docIds.includes(docId))) await deleteDocument(docId);
  }
}

export async function confirmField(item: Item, key: ItemFieldKey, env: FlowEnv): Promise<Item> {
  const field = item.fields[key];
  if (field === undefined) return item;
  const next: Item = {
    ...item,
    fields: { ...item.fields, [key]: { ...field, status: "confirmed" } },
    updatedAt: env.now(),
  };
  next.mergeKey = mergeKeyOf(next);
  await putItems([next]);
  return next;
}

export async function editField(
  item: Item,
  key: ItemFieldKey,
  value: string,
  env: FlowEnv,
): Promise<Item> {
  const field = item.fields[key];
  if (field === undefined) return item;
  const next: Item = {
    ...item,
    fields: { ...item.fields, [key]: { ...field, value: value.trim(), status: "edited" } },
    updatedAt: env.now(),
  };
  next.mergeKey = mergeKeyOf(next);
  await putItems([next]);
  return next;
}

export async function dismissIbanWarning(item: Item, env: FlowEnv): Promise<Item> {
  if (item.ibanWarning === null) return item;
  const next: Item = {
    ...item,
    ibanWarning: { ...item.ibanWarning, dismissed: true },
    updatedAt: env.now(),
  };
  await putItems([next]);
  return next;
}

/** The sample letter, read through the same pipeline. */
export async function sampleFile(): Promise<File> {
  const res = await fetch("/sample/brightwater-bill.png");
  if (!res.ok) throw new ReadingError("cant_decode");
  return new File([await res.blob()], "brightwater-bill.png", { type: "image/png" });
}

/** Removes documents that no item refers to (a letter whose reading failed part-way). */
export async function dropOrphanDocument(docId: string): Promise<void> {
  const items = await listItems();
  if (!items.some((i) => i.docIds.includes(docId))) await deleteDocument(docId);
}
