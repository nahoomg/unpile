// Items in IndexedDB.

import { db } from "./db.ts";
import type { Item } from "./types.ts";

export async function listItems(): Promise<Item[]> {
  return (await db()).getAll("items");
}

export async function getItem(id: string): Promise<Item | null> {
  return (await (await db()).get("items", id)) ?? null;
}

export async function putItems(items: readonly Item[]): Promise<void> {
  if (items.length === 0) return;
  const tx = (await db()).transaction("items", "readwrite");
  await Promise.all([...items.map((item) => tx.store.put(item)), tx.done]);
}

export async function removeItem(id: string): Promise<void> {
  await (await db()).delete("items", id);
}
