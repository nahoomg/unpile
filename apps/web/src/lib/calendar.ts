// Add to calendar: an .ics file the user's calendar app imports (SPEC §7.5).

import { buildIcs, icsFileName, type Item } from "@unpile/core";

/** Downloads the item's calendar file; returns false when it has no due date. */
export function downloadCalendar(item: Item, daysBefore: number): boolean {
  const ics = buildIcs(item, daysBefore, Date.now());
  if (ics === null) return false;
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = icsFileName(item.title);
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 10_000);
  return true;
}
