// Documents and page images in IndexedDB.

import { db } from "./db.ts";
import type { DocumentRecord, PageImage } from "./types.ts";

export async function saveDocument(doc: DocumentRecord, images: PageImage[]): Promise<void> {
  const tx = (await db()).transaction(["documents", "pageImages"], "readwrite");
  await Promise.all([
    tx.objectStore("documents").put(doc),
    ...images.map((image) => tx.objectStore("pageImages").put(image)),
    tx.done,
  ]);
}

export async function getDocument(id: string): Promise<DocumentRecord | null> {
  return (await (await db()).get("documents", id)) ?? null;
}

export async function putDocument(doc: DocumentRecord): Promise<void> {
  await (await db()).put("documents", doc);
}

export async function listDocuments(): Promise<DocumentRecord[]> {
  const docs = await (await db()).getAll("documents");
  return docs.sort((a, b) => b.receivedAt - a.receivedAt);
}

export async function pageImages(docId: string): Promise<PageImage[]> {
  const range = IDBKeyRange.bound([docId, 0], [docId, Number.MAX_SAFE_INTEGER]);
  return (await db()).getAll("pageImages", range);
}

export async function deleteDocument(id: string): Promise<void> {
  const tx = (await db()).transaction(["documents", "pageImages", "outbox"], "readwrite");
  const range = IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER]);
  await Promise.all([
    tx.objectStore("documents").delete(id),
    tx.objectStore("pageImages").delete(range),
    tx.objectStore("outbox").delete(id),
    tx.done,
  ]);
}
