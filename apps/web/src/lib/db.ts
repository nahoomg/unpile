// IndexedDB (SPEC §8.3): database `unpile`, version 1. CryptoKeys are stored by structured clone.

import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { DocumentRecord, Item, OutboxEntry, PageImage } from "./types.ts";

export interface IdentityRecord {
  recoveryCode: string;
  deviceId: string;
  /** ECDSA P-256, non-extractable. */
  signPrivate: CryptoKey;
  /** The 65-byte sign public key. */
  signPublic: Uint8Array;
  /** ECDH P-256, non-extractable. */
  hpkePrivate: CryptoKey;
  /** ECDH P-256, extractable (HPKE opening needs the pair). */
  hpkePublic: CryptoKey;
  /** The 65-byte HPKE public key. */
  hpkePublicRaw: Uint8Array;
  /** AES-256-GCM, non-extractable. */
  backupKey: CryptoKey;
  registeredAt: number | null;
  codeSavedAt: number | null;
}

export type OcrLangs = "eng" | "deu" | "eng+deu";
export type DigestSetting = "off" | "sun18" | "mon08";

export interface PushSubscriptionKeys {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface Settings {
  ocrLangs: OcrLangs;
  privateMode: boolean;
  /** Days before the due date; 0 means on the day. */
  reminderDays: number[];
  autoReminders: boolean;
  digest: DigestSetting;
  push: PushSubscriptionKeys | null;
  /** Server time minus device time, in seconds. */
  serverTimeOffset: number;
  /** The private forwarding address, once turned on. */
  intakeAddress: string | null;
}

export const DEFAULT_SETTINGS: Settings = {
  ocrLangs: "eng+deu",
  privateMode: false,
  reminderDays: [3],
  autoReminders: true,
  digest: "sun18",
  push: null,
  serverTimeOffset: 0,
  intakeAddress: null,
};

export type ReminderSource = "auto" | "manual" | "digest" | "test";

export interface LocalReminder {
  id: string;
  source: ReminderSource;
  /** The plaintext payload (SPEC §4.6), kept so it can be re-encrypted. */
  payload: PushPayload;
  sendAt: number;
  ttl: number;
  urgency: "normal" | "high";
  itemId: string | null;
}

export interface PushPayload {
  v: 1;
  kind: "due" | "digest" | "mail" | "test";
  title: string;
  body: string;
  tag: string;
  itemId?: string;
}

interface UnpileDB extends DBSchema {
  identity: { key: "self"; value: IdentityRecord };
  settings: { key: "self"; value: Settings };
  documents: { key: string; value: DocumentRecord };
  pageImages: { key: [string, number]; value: PageImage };
  items: {
    key: string;
    value: Item;
    indexes: { state: string; mergeKey: string; senderKey: string };
  };
  outbox: { key: string; value: OutboxEntry };
  reminders: { key: string; value: LocalReminder };
}

export type Db = IDBPDatabase<UnpileDB>;

let dbPromise: Promise<Db> | null = null;

export function db(): Promise<Db> {
  dbPromise ??= openDB<UnpileDB>("unpile", 1, {
    upgrade(database) {
      database.createObjectStore("identity");
      database.createObjectStore("settings");
      database.createObjectStore("documents", { keyPath: "id" });
      database.createObjectStore("pageImages", { keyPath: ["docId", "page"] });
      const items = database.createObjectStore("items", { keyPath: "id" });
      items.createIndex("state", "state");
      items.createIndex("mergeKey", "mergeKey");
      items.createIndex("senderKey", "senderKey");
      database.createObjectStore("outbox", { keyPath: "docId" });
      database.createObjectStore("reminders", { keyPath: "id" });
    },
  });
  return dbPromise;
}

/** Closes and forgets the connection (used by Delete everything and tests). */
export async function closeDb(): Promise<void> {
  if (dbPromise === null) return;
  const database = await dbPromise;
  database.close();
  dbPromise = null;
}

export async function getSettings(): Promise<Settings> {
  const stored = await (await db()).get("settings", "self");
  return { ...DEFAULT_SETTINGS, ...stored };
}

export async function updateSettings(patch: Partial<Settings>): Promise<Settings> {
  const next = { ...(await getSettings()), ...patch };
  await (await db()).put("settings", next, "self");
  return next;
}

export async function getIdentity(): Promise<IdentityRecord | null> {
  return (await (await db()).get("identity", "self")) ?? null;
}

export async function putIdentity(identity: IdentityRecord): Promise<void> {
  await (await db()).put("identity", identity, "self");
}

/** Deletes the whole database. */
export async function deleteDatabase(): Promise<void> {
  await closeDb();
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase("unpile");
    req.onsuccess = () => {
      resolve();
    };
    req.onerror = () => {
      reject(req.error ?? new Error("Could not delete the database"));
    };
    req.onblocked = () => {
      resolve();
    };
  });
}
