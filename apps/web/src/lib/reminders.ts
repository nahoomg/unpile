// Reminders on the device (SPEC §7.4). Each reminder's plaintext stays in the local store, so it
// can be re-encrypted when the push subscription changes; the server gets only ciphertext.

import { ApiError, serverNow, signedFetch } from "./api.ts";
import { db, getSettings, type LocalReminder } from "./db.ts";
import { encryptForThisDevice } from "./push.ts";
import { S } from "./strings.ts";

const DAY_S = 86_400;

async function upload(reminder: LocalReminder): Promise<void> {
  const payload = await encryptForThisDevice(reminder.payload);
  await signedFetch("PUT", `/api/reminders/${encodeURIComponent(reminder.id)}`, {
    sendAt: reminder.sendAt,
    payload,
    ttl: reminder.ttl,
    urgency: reminder.urgency,
  });
}

/** Stores a reminder locally, and uploads it when notifications are on. */
export async function saveReminder(reminder: LocalReminder): Promise<void> {
  await (await db()).put("reminders", reminder);
  if ((await getSettings()).push !== null) await upload(reminder);
}

/** Deletes a reminder locally and on the server. */
export async function removeReminder(id: string): Promise<void> {
  await (await db()).delete("reminders", id);
  if ((await getSettings()).push === null) return;
  try {
    await signedFetch("DELETE", `/api/reminders/${encodeURIComponent(id)}`);
  } catch (err) {
    if (!(err instanceof ApiError) || err.code === "network") throw err;
  }
}

export async function localReminders(): Promise<LocalReminder[]> {
  return (await db()).getAll("reminders");
}

/** Re-encrypts and re-uploads every future reminder, after the subscription changed. */
export async function reuploadAllReminders(): Promise<void> {
  const now = Date.now() / 1000;
  for (const reminder of await localReminders()) {
    if (reminder.sendAt < now) {
      await (await db()).delete("reminders", reminder.id);
      continue;
    }
    await upload(reminder);
  }
}

/** Settings → Send a test notification: kind `test`, ID `test`, 2 minutes ahead. */
export async function sendTestNotification(): Promise<void> {
  await saveReminder({
    id: "test",
    payload: { v: 1, kind: "test", title: S.pushTestTitle, body: S.pushTestBody, tag: "test" },
    sendAt: (await serverNow()) + 120,
    ttl: DAY_S,
    urgency: "normal",
    itemId: null,
  });
}
