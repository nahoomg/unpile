// Every user-visible string in the app (SPEC §10.3). Tests assert some of these verbatim.

export const S = {
  appName: "Unpile",
  emptyTitle: "Nothing to do",
  emptyText: "Snap a letter or forward a bill, and Unpile tells you what it wants and when.",
  addLetter: "Add a letter",
  takePhoto: "Take a photo",
  chooseFile: "Choose a file",
  trySample: "Try a sample letter",
  settings: "Settings",
  back: "Back",
  notFound: "This page doesn't exist.",
  goHome: "Go to the list",
} as const;

/** Fills `{name}` placeholders. */
export function fmt(template: string, values: Readonly<Record<string, string | number>>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => {
    const value = values[key];
    return value === undefined ? whole : String(value);
  });
}
