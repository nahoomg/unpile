// Backup files (SPEC §4.6): "UNPB", version 0x01, a 12-byte IV, then AES-256-GCM of the gzipped
// JSON, with bytes 0–4 as additional data. Only this recovery code's backup key can open it.

import { fromB64u, toB64u } from "@unpile/core";
import { db, getIdentity, getSettings, updateSettings, type Settings } from "./db.ts";
import { ensureLocalIdentity } from "./identity.ts";
import type { DocumentRecord, Item, PageImage } from "./types.ts";

const MAGIC = [0x55, 0x4e, 0x50, 0x42]; // "UNPB"
const VERSION = 0x01;
const HEADER = Uint8Array.from([...MAGIC, VERSION]);

interface BackupJson {
  v: 1;
  exportedAt: string;
  deviceId: string;
  settings: Pick<
    Settings,
    "ocrLangs" | "privateMode" | "reminderDays" | "autoReminders" | "digest"
  >;
  items: Item[];
  documents: DocumentRecord[];
  pages: Array<{ docId: string; page: number; width: number; height: number; jpegBase64: string }>;
}

export class BackupError extends Error {
  readonly reason: "wrong_key" | "invalid";

  constructor(reason: "wrong_key" | "invalid") {
    super(reason);
    this.reason = reason;
  }
}

async function gzip(bytes: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new Blob([Uint8Array.from(bytes)])
    .stream()
    .pipeThrough(new CompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function gunzip(bytes: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new Blob([Uint8Array.from(bytes)])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export function backupFileName(at: Date): string {
  const day = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}-${String(at.getDate()).padStart(2, "0")}`;
  return `unpile-backup-${day}.unpile`;
}

export async function exportBackup(now = new Date()): Promise<{ blob: Blob; name: string }> {
  const identity = await ensureLocalIdentity();
  const database = await db();
  const settings = await getSettings();
  const images: PageImage[] = await database.getAll("pageImages");
  const pages = await Promise.all(
    images.map(async (image) => ({
      docId: image.docId,
      page: image.page,
      width: image.width,
      height: image.height,
      jpegBase64: toB64u(new Uint8Array(await image.blob.arrayBuffer())),
    })),
  );
  const json: BackupJson = {
    v: 1,
    exportedAt: now.toISOString(),
    deviceId: identity.deviceId,
    settings: {
      ocrLangs: settings.ocrLangs,
      privateMode: settings.privateMode,
      reminderDays: settings.reminderDays,
      autoReminders: settings.autoReminders,
      digest: settings.digest,
    },
    items: await database.getAll("items"),
    documents: await database.getAll("documents"),
    pages,
  };
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = await gzip(new TextEncoder().encode(JSON.stringify(json)));
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: HEADER },
      identity.backupKey,
      plain,
    ),
  );
  const out = new Uint8Array(HEADER.length + iv.length + cipher.length);
  out.set(HEADER, 0);
  out.set(iv, HEADER.length);
  out.set(cipher, HEADER.length + iv.length);
  return { blob: new Blob([out], { type: "application/octet-stream" }), name: backupFileName(now) };
}

function isBackup(value: unknown): value is BackupJson {
  if (typeof value !== "object" || value === null) return false;
  const o = value as Record<string, unknown>;
  return (
    o.v === 1 && Array.isArray(o.items) && Array.isArray(o.documents) && Array.isArray(o.pages)
  );
}

/** Restores items, documents and page images from a backup made with this recovery code. */
export async function importBackup(file: Blob): Promise<{ items: number; documents: number }> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length < 5 + 12 + 16 || !HEADER.every((b, i) => bytes[i] === b)) {
    throw new BackupError("invalid");
  }
  const identity = (await getIdentity()) ?? (await ensureLocalIdentity());
  let plain: Uint8Array;
  try {
    plain = new Uint8Array(
      await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: bytes.slice(5, 17), additionalData: HEADER },
        identity.backupKey,
        bytes.slice(17),
      ),
    );
  } catch {
    throw new BackupError("wrong_key");
  }
  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder().decode(await gunzip(plain)));
  } catch {
    throw new BackupError("invalid");
  }
  if (!isBackup(json)) throw new BackupError("invalid");
  const database = await db();
  const tx = database.transaction(["items", "documents", "pageImages"], "readwrite");
  await Promise.all([
    ...json.items.map((item) => tx.objectStore("items").put(item)),
    ...json.documents.map((doc) => tx.objectStore("documents").put(doc)),
    ...json.pages.map((p) =>
      tx.objectStore("pageImages").put({
        docId: p.docId,
        page: p.page,
        width: p.width,
        height: p.height,
        blob: new Blob([fromB64u(p.jpegBase64)], { type: "image/jpeg" }),
      }),
    ),
    tx.done,
  ]);
  await updateSettings(json.settings);
  return { items: json.items.length, documents: json.documents.length };
}
