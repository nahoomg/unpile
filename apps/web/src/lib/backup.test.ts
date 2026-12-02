import { beforeEach, describe, expect, it } from "vitest";
import { backupFileName, BackupError, exportBackup, importBackup } from "./backup.ts";
import { db, deleteDatabase, putIdentity } from "./db.ts";
import { ensureLocalIdentity } from "./identity.ts";
import { listItems } from "./items-store.ts";
import type { Item } from "./types.ts";

const ITEM: Item = {
  id: "item-1",
  kind: "pay",
  title: "Pay Brightwater Utilities Ltd",
  summary: "",
  fields: {
    amount: {
      value: "84.20",
      currency: "EUR",
      quote: "€84.20",
      status: "verified",
      docId: "doc-1",
      boxes: [],
    },
  },
  state: "open",
  docIds: ["doc-1"],
  history: [],
  mergeKey: null,
  senderKey: "brightwater utilities",
  ibanWarning: null,
  mode: "ai",
  documentType: "bill",
  actionIndex: 0,
  noAction: false,
  createdAt: 1,
  updatedAt: 1,
};

beforeEach(async () => {
  await deleteDatabase();
});

async function seed(): Promise<void> {
  const database = await db();
  await database.put("items", ITEM);
  await database.put("pageImages", {
    docId: "doc-1",
    page: 0,
    width: 10,
    height: 10,
    blob: new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: "image/jpeg" }),
  });
}

describe("AC7.3 backups", () => {
  it("AC7.3 round-trips items and page images under the same recovery code", async () => {
    await seed();
    const identity = await ensureLocalIdentity();
    const { blob, name } = await exportBackup(new Date(2026, 11, 20));
    expect(name).toBe("unpile-backup-2026-12-20.unpile");

    await deleteDatabase();
    await putIdentity(identity);
    expect(await listItems()).toEqual([]);
    expect(await importBackup(blob)).toEqual({ items: 1, documents: 0 });
    expect(await listItems()).toEqual([ITEM]);
    const [image] = await (await db()).getAll("pageImages");
    expect(new Uint8Array(await (image?.blob ?? new Blob()).arrayBuffer())).toEqual(
      new Uint8Array([0xff, 0xd8, 0xff]),
    );
  });

  it("AC7.3 starts with UNPB, version 1 and a 12-byte IV", async () => {
    await seed();
    const { blob } = await exportBackup();
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect([...bytes.slice(0, 5)]).toEqual([0x55, 0x4e, 0x50, 0x42, 0x01]);
    expect(bytes.length).toBeGreaterThan(5 + 12 + 16);
  });

  it("AC7.3 refuses a backup made under another recovery code", async () => {
    await seed();
    const { blob } = await exportBackup();
    await deleteDatabase();
    await ensureLocalIdentity();
    const err = await importBackup(blob).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(BackupError);
    expect((err as BackupError).reason).toBe("wrong_key");
  });

  it("rejects files that aren't backups", async () => {
    const err = await importBackup(new Blob(["not a backup"])).catch((e: unknown) => e);
    expect((err as BackupError).reason).toBe("invalid");
    expect(backupFileName(new Date(2027, 0, 5))).toBe("unpile-backup-2027-01-05.unpile");
  });
});
