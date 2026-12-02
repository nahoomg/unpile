// Weekly digest planning (SPEC §7.4): one reminder for each of the 4 ISO weeks starting next
// Monday that has something due, sent the evening before (Sunday 18:00) or on the week's first
// morning (Monday 08:00), local time. The caller writes the text.

import {
  addDays,
  compareDates,
  isoWeek,
  localDate,
  localDateTime,
  parseIsoDate,
  startOfIsoWeek,
  type CivilDate,
} from "./civil-date.ts";
import type { Item } from "./items.ts";

export type DigestSetting = "off" | "sun18" | "mon08";

export interface DigestWeek {
  /** `digest-<ISO year>-W<ww>` */
  id: string;
  monday: CivilDate;
  /** Unix seconds. */
  sendAt: number;
  /** Open items due that week, by due date then arrival. */
  items: Array<{ item: Item; due: CivilDate }>;
}

export const DIGEST_WEEKS = 4;

export function digestId(monday: CivilDate): string {
  const { year, week } = isoWeek(monday);
  return `digest-${year}-W${String(week).padStart(2, "0")}`;
}

export function planDigests(
  items: readonly Item[],
  setting: DigestSetting,
  now: Date,
): DigestWeek[] {
  if (setting === "off") return [];
  const today = localDate(now);
  const nextMonday = addDays(startOfIsoWeek(today), 7);
  const open = items
    .filter((i) => i.state === "open")
    .map((item) => ({ item, due: parseIsoDate(item.fields.dueDate?.value ?? "") }))
    .filter((e): e is { item: Item; due: CivilDate } => e.due !== null);
  const out: DigestWeek[] = [];
  for (let w = 0; w < DIGEST_WEEKS; w++) {
    const monday = addDays(nextMonday, 7 * w);
    const sunday = addDays(monday, 6);
    const due = open
      .filter((e) => compareDates(e.due, monday) >= 0 && compareDates(e.due, sunday) <= 0)
      .sort((a, b) => compareDates(a.due, b.due) || a.item.createdAt - b.item.createdAt);
    if (due.length === 0) continue;
    const send =
      setting === "sun18" ? localDateTime(addDays(monday, -1), 18) : localDateTime(monday, 8);
    if (send.getTime() <= now.getTime()) continue;
    out.push({
      id: digestId(monday),
      monday,
      sendAt: Math.floor(send.getTime() / 1000),
      items: due,
    });
  }
  return out;
}
