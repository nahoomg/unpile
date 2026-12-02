// IBANs (SPEC §5.4): capital letters, check digits, then 11–30 characters, optionally grouped.

export interface IbanMatch {
  /** Without spaces. */
  value: string;
  valid: boolean;
  start: number;
  end: number;
}

const LENGTHS: Readonly<Record<string, number>> = {
  AT: 20,
  BE: 16,
  CH: 21,
  DE: 22,
  DK: 18,
  ES: 24,
  FI: 18,
  FR: 27,
  GB: 22,
  IE: 22,
  IT: 27,
  LU: 20,
  NL: 18,
  NO: 15,
  PL: 28,
  PT: 25,
  SE: 24,
};

const CANDIDATE = /(?<![A-Za-z0-9])[A-Z]{2}\d{2}(?: ?[A-Z0-9]){11,30}/g;

export function mod97(iban: string): number {
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let rest = 0;
  for (const ch of rearranged) {
    const code = ch.charCodeAt(0);
    const value = code >= 65 && code <= 90 ? String(code - 55) : ch;
    for (const digit of value) rest = (rest * 10 + Number(digit)) % 97;
  }
  return rest;
}

export function isValidIban(value: string): boolean {
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(value)) return false;
  const length = LENGTHS[value.slice(0, 2)];
  if (length !== undefined && value.length !== length) return false;
  return mod97(value) === 1;
}

export function normalizeIban(value: string): string {
  return value.replace(/\s+/g, "").toUpperCase();
}

/**
 * Every IBAN candidate. When a whole candidate is invalid, trailing groups are dropped one at a
 * time; the first valid prefix wins, otherwise the whole candidate is kept as invalid.
 */
export function findIbans(text: string): IbanMatch[] {
  const out: IbanMatch[] = [];
  for (const m of text.matchAll(CANDIDATE)) {
    const raw = m[0];
    const start = m.index;
    const groups = raw.split(" ");
    let match: IbanMatch | null = null;
    for (let n = groups.length; n >= 1; n--) {
      const part = groups.slice(0, n).join(" ");
      const value = part.replace(/ /g, "");
      if (value.length < 15) break;
      if (isValidIban(value)) {
        match = { value, valid: true, start, end: start + part.length };
        break;
      }
    }
    out.push(
      match ?? { value: raw.replace(/ /g, ""), valid: false, start, end: start + raw.length },
    );
  }
  return out;
}
