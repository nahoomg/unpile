// Records the app stores on the device. Filled in by the reading and item phases.

export interface DocumentRecord {
  id: string;
  receivedAt: number;
}

export interface PageImage {
  docId: string;
  page: number;
  blob: Blob;
  width: number;
  height: number;
}

export interface ItemRecord {
  id: string;
  state: "open" | "done" | "dismissed";
  mergeKey: string;
  senderKey: string;
}

export interface OutboxEntry {
  docId: string;
  attempts: number;
  nextTryAt: number;
}
