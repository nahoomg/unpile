import { describe, expect, it } from "vitest";
import { findIbans, isValidIban } from "../../src/parse/iban.ts";

describe("AC4.3 IBAN parser", () => {
  it("AC4.3 IBAN: IE29 AIBK 9311 5212 3456 78 is valid", () => {
    expect(findIbans("IBAN: IE29 AIBK 9311 5212 3456 78")).toMatchObject([
      { value: "IE29AIBK93115212345678", valid: true },
    ]);
  });

  it("AC4.3 DE89 3704 0044 0532 0130 00 is valid", () => {
    expect(findIbans("DE89 3704 0044 0532 0130 00")).toMatchObject([
      { value: "DE89370400440532013000", valid: true },
    ]);
  });

  it("AC4.3 GB33BUKB20201555555555 is valid", () => {
    expect(findIbans("GB33BUKB20201555555555")).toMatchObject([
      { value: "GB33BUKB20201555555555", valid: true },
    ]);
  });

  it("AC4.3 DE89 3704 0044 0532 0130 01 fails the checksum", () => {
    const [m] = findIbans("DE89 3704 0044 0532 0130 01");
    expect(m).toMatchObject({ value: "DE89370400440532013001", valid: false });
  });

  it("AC4.3 IE29 AIBK 9311 5212 3456 has the wrong length for IE", () => {
    const [m] = findIbans("IE29 AIBK 9311 5212 3456");
    expect(m).toMatchObject({ value: "IE29AIBK931152123456", valid: false });
    expect(isValidIban("IE29AIBK931152123456")).toBe(false);
  });

  it("drops trailing groups that aren't part of the IBAN", () => {
    const text = "IBAN: DE89 3704 0044 0532 0130 00 VERWENDUNG";
    const [m] = findIbans(text);
    expect(m).toMatchObject({ value: "DE89370400440532013000", valid: true });
    expect(text.slice(m?.start, m?.end)).toBe("DE89 3704 0044 0532 0130 00");
  });
});
