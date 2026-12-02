// Home's groups (SPEC §10.1): open items by the device's local date, then Done.

import { compareDates, daysBetween, type CivilDate } from "@unpile/core";
import { dueDateOf } from "./format.ts";
import type { Item } from "./types.ts";

export interface Groups {
  overdue: Item[];
  thisWeek: Item[];
  later: Item[];
  noDate: Item[];
  done: Item[];
}

/** "This week" is today and the six days after it. */
export const THIS_WEEK_DAYS = 7;

function byDueThenArrival(a: Item, b: Item): number {
  const da = dueDateOf(a.fields.dueDate);
  const db = dueDateOf(b.fields.dueDate);
  if (da !== null && db !== null) {
    const c = compareDates(da, db);
    if (c !== 0) return c;
  }
  return a.createdAt - b.createdAt;
}

export function groupItems(items: readonly Item[], today: CivilDate): Groups {
  const groups: Groups = { overdue: [], thisWeek: [], later: [], noDate: [], done: [] };
  for (const item of items) {
    if (item.state === "done") {
      groups.done.push(item);
      continue;
    }
    if (item.state !== "open") continue;
    const due = dueDateOf(item.fields.dueDate);
    if (due === null) groups.noDate.push(item);
    else if (compareDates(due, today) < 0) groups.overdue.push(item);
    else if (daysBetween(today, due) < THIS_WEEK_DAYS) groups.thisWeek.push(item);
    else groups.later.push(item);
  }
  groups.overdue.sort(byDueThenArrival);
  groups.thisWeek.sort(byDueThenArrival);
  groups.later.sort(byDueThenArrival);
  groups.noDate.sort((a, b) => a.createdAt - b.createdAt);
  groups.done.sort((a, b) => b.updatedAt - a.updatedAt);
  return groups;
}
