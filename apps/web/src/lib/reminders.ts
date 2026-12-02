// Reminders on the device (SPEC §7.4). Each reminder's plaintext stays in the local store, so it
// can be re-encrypted when the push subscription changes; the server gets only ciphertext.
// Due reminders fire at 09:00 local time N days before the due date; digests cover the next four
// ISO weeks.

import {
  addDays,
  daysBetween,
  localDate,
  localDateTime,
  parseIsoDate,
  planDigests,
  type DigestWeek,
  type Item,
} from "@unpile/core";
import { ApiError, serverNow, signedFetch } from "./api.ts";
import { db, getSettings, type LocalReminder, type PushPayload } from "./db.ts";
import { formatAmount, uiLocale } from "./format.ts";
import { listItems } from "./items-store.ts";
import { encryptForThisDevice } from "./push.ts";
import { fmt, S } from "./strings.ts";

const DAY_S = 86_400;
export const REMIND_HOUR = 9;

export function dueReminderId(itemId: string, days: number | "at"): string {
  return `due-${itemId}-${days}`;
}

function payee(item: Item): string {
  return item.fields.payee?.value ?? item.title;
}

export function duePayload(item: Item, days: number): PushPayload {
  const who = payee(item);
  const title =
    days === 0
      ? fmt(S.remindDueToday, { payee: who })
      : days === 1
        ? fmt(S.remindDueTomorrow, { payee: who })
        : fmt(S.remindDueIn, { n: days, payee: who });
  const parts: string[] = [];
  const amount = item.fields.amount;
  if (amount !== undefined) parts.push(formatAmount(amount.value, amount.currency));
  const reference = item.fields.reference;
  if (reference !== undefined) parts.push(fmt(S.remindRef, { reference: reference.value }));
  return {
    v: 1,
    kind: "due",
    title,
    body: parts.join(" · "),
    tag: `item-${item.id}`,
    itemId: item.id,
  };
}

/** The reminder N days before an item's due date at 09:00 local time, or null if past. */
export function dueReminder(item: Item, days: number, nowMs: number): LocalReminder | null {
  const due = parseIsoDate(item.fields.dueDate?.value ?? "");
  if (due === null || item.state !== "open") return null;
  const sendAt = Math.floor(localDateTime(addDays(due, -days), REMIND_HOUR).getTime() / 1000);
  if (sendAt * 1000 <= nowMs) return null;
  return {
    id: dueReminderId(item.id, days),
    source: "auto",
    payload: duePayload(item, days),
    sendAt,
    ttl: DAY_S,
    urgency: days === 0 ? "high" : "normal",
    itemId: item.id,
  };
}

export function digestPayload(week: DigestWeek): PushPayload {
  const n = week.items.length;
  const day = new Intl.DateTimeFormat(uiLocale(), { weekday: "short", timeZone: "UTC" });
  const lines = week.items.slice(0, 3).map(({ item, due }) => {
    const amount = item.fields.amount;
    const money = amount === undefined ? "" : ` ${formatAmount(amount.value, amount.currency)}`;
    return `${payee(item)}${money} (${day.format(Date.UTC(due.y, due.m - 1, due.d))})`;
  });
  return {
    v: 1,
    kind: "digest",
    title: n === 1 ? S.digestOne : fmt(S.digestMany, { n }),
    body: lines.join("\n"),
    tag: week.id,
  };
}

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

export async function remindersFor(itemId: string): Promise<LocalReminder[]> {
  return (await localReminders())
    .filter((r) => r.itemId === itemId)
    .sort((a, b) => a.sendAt - b.sendAt);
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

function daysUntilDue(item: Item, at: Date): number {
  const due = parseIsoDate(item.fields.dueDate?.value ?? "");
  return due === null ? 0 : Math.max(0, daysBetween(localDate(at), due));
}

/** The reminder sheet: N days before (manual), or a chosen local date and time. */
export async function setItemReminder(
  item: Item,
  when: number | Date,
): Promise<LocalReminder | null> {
  let reminder: LocalReminder | null;
  if (typeof when === "number") {
    reminder = dueReminder(item, when, Date.now());
    if (reminder !== null) reminder = { ...reminder, source: "manual" };
  } else {
    const sendAt = Math.floor(when.getTime() / 1000);
    reminder =
      when.getTime() <= Date.now()
        ? null
        : {
            id: dueReminderId(item.id, "at"),
            source: "manual",
            payload: duePayload(item, daysUntilDue(item, when)),
            sendAt,
            ttl: DAY_S,
            urgency: "normal",
            itemId: item.id,
          };
  }
  if (reminder !== null) await saveReminder(reminder);
  return reminder;
}

function sameReminder(a: LocalReminder, b: LocalReminder): boolean {
  return (
    a.sendAt === b.sendAt &&
    a.ttl === b.ttl &&
    a.urgency === b.urgency &&
    JSON.stringify(a.payload) === JSON.stringify(b.payload)
  );
}

let syncing: Promise<void> | null = null;
let again = false;

/** Whether another sync was asked for while one was running; resets the flag. */
function takeAgain(): boolean {
  const value = again;
  again = false;
  return value;
}

/**
 * Brings stored reminders in line with the items: automatic due reminders for open items, kept
 * manual ones (recomputed when the due date moves), and the weekly digests. Reminders for items
 * that are done, dismissed or deleted are removed, here and on the server.
 */
export function syncReminders(nowMs = Date.now()): Promise<void> {
  if (syncing !== null) {
    again = true;
    return syncing;
  }
  syncing = (async () => {
    do {
      await syncOnce(nowMs);
    } while (takeAgain());
  })().finally(() => {
    syncing = null;
  });
  return syncing;
}

async function syncOnce(nowMs: number): Promise<void> {
  const settings = await getSettings();
  if (settings.push === null) return;
  const items = await listItems();
  const open = new Map(items.filter((i) => i.state === "open").map((i) => [i.id, i]));
  const existing = await localReminders();
  const wanted = new Map<string, LocalReminder>();

  if (settings.autoReminders) {
    for (const item of open.values()) {
      for (const days of settings.reminderDays) {
        const reminder = dueReminder(item, days, nowMs);
        if (reminder !== null) wanted.set(reminder.id, reminder);
      }
    }
  }
  for (const reminder of existing) {
    if (reminder.source !== "manual" || reminder.itemId === null) continue;
    const item = open.get(reminder.itemId);
    if (item === undefined) continue;
    const days = /-(\d+)$/.exec(reminder.id)?.[1];
    const next =
      days === undefined
        ? {
            ...reminder,
            payload: duePayload(item, daysUntilDue(item, new Date(reminder.sendAt * 1000))),
          }
        : dueReminder(item, Number(days), nowMs);
    if (next !== null && next.sendAt * 1000 > nowMs)
      wanted.set(reminder.id, { ...next, source: "manual" });
  }
  for (const week of planDigests(items, settings.digest, new Date(nowMs))) {
    wanted.set(week.id, {
      id: week.id,
      source: "digest",
      payload: digestPayload(week),
      sendAt: week.sendAt,
      ttl: DAY_S,
      urgency: "normal",
      itemId: null,
    });
  }

  const nowS = nowMs / 1000;
  const serverNowS = await serverNow();
  for (const reminder of existing) {
    if (reminder.source === "test") {
      if (reminder.sendAt < serverNowS) await (await db()).delete("reminders", reminder.id);
      continue;
    }
    if (!wanted.has(reminder.id) || reminder.sendAt < nowS) await removeReminder(reminder.id);
  }
  for (const reminder of wanted.values()) {
    const current = existing.find((r) => r.id === reminder.id);
    if (current !== undefined && sameReminder(current, reminder)) continue;
    await saveReminder(reminder);
  }
}

/** Settings → Send a test notification: kind `test`, ID `test`, 2 minutes ahead. */
export async function sendTestNotification(): Promise<void> {
  await saveReminder({
    id: "test",
    source: "test",
    payload: { v: 1, kind: "test", title: S.pushTestTitle, body: S.pushTestBody, tag: "test" },
    sendAt: (await serverNow()) + 120,
    ttl: DAY_S,
    urgency: "normal",
    itemId: null,
  });
}
