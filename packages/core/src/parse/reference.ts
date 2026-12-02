// References (SPEC §5.4): the value's letters and digits must appear, contiguous and in order,
// among the text's letters and digits, ignoring case.

export function alnum(text: string): string {
  return text.replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();
}

export function referenceMatches(value: string, text: string): boolean {
  const v = alnum(value);
  return v !== "" && alnum(text).includes(v);
}

/** The token after a keyword: 4–30 letters, digits, "-" or "/", containing a digit. */
export function referenceTokenAt(
  text: string,
  from: number,
): { token: string; start: number } | null {
  const m = /^[\s:.#°-]*(?:no\.?|nr\.?)?[\s:.#-]*([A-Za-z0-9][A-Za-z0-9/-]{3,29})/i.exec(
    text.slice(from, from + 60),
  );
  const token = m?.[1];
  if (token === undefined || !/\d/.test(token)) return null;
  return { token, start: from + (m?.[0].length ?? 0) - token.length };
}
