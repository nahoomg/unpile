// The real environment for the flow: the signed API, identity, reminders and the browser.

import { parseExtractResponse } from "@unpile/core";
import { signedJson } from "./api.ts";
import type { FlowEnv } from "./flow.ts";
import { ensureIdentity } from "./identity.ts";
import { localReminders, removeReminder } from "./reminders.ts";

export const appEnv: FlowEnv = {
  extract: (text, locale, source) =>
    signedJson("POST", "/api/extract", parseExtractResponse, { text, locale, source }),
  ensureIdentity,
  removeReminder,
  reminderIdsFor: async (itemId) =>
    (await localReminders()).filter((r) => r.itemId === itemId).map((r) => r.id),
  persist: async () => {
    await navigator.storage.persist();
  },
  now: () => Date.now(),
  online: () => navigator.onLine,
};
