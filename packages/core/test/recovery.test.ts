import { describe, expect, it } from "vitest";
import { fromHex } from "../src/b64.ts";
import { crockfordDecode, crockfordEncode } from "../src/crockford.ts";
import { generateSecret, recoveryCodeFromSecret, secretFromRecoveryCode } from "../src/recovery.ts";

const SECRET = fromHex("000102030405060708090a0b0c0d0e0f");
const CODE = "000G-40R4-0M30-E209-185G-R38E-1XZ3-RMHF";
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

describe("AC1.3 recovery codes", () => {
  it("AC1.3 formats 32 Crockford characters in 8 groups of 4", () => {
    const code = recoveryCodeFromSecret(SECRET);
    expect(code).toBe(CODE);
    expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){7}$/);
  });

  it("AC1.3 decodes ignoring case, spaces and hyphens", () => {
    const variants = [CODE, CODE.toLowerCase(), CODE.replace(/-/g, " "), CODE.replace(/-/g, "")];
    for (const variant of variants) expect(secretFromRecoveryCode(variant)).toEqual(SECRET);
    expect(secretFromRecoveryCode(`  ${CODE.replace(/-/g, " - ")}  `)).toEqual(SECRET);
  });

  it("AC1.3 reads I and L as 1 and O as 0", () => {
    expect(crockfordDecode("1")).toEqual(crockfordDecode("I"));
    expect(crockfordDecode("ILil10Oo")).toEqual(crockfordDecode("11111000"));
    expect(secretFromRecoveryCode(CODE.replace(/0/g, "O").replace(/1/g, "l"))).toEqual(SECRET);
  });

  it("AC1.3 fails the checksum on any single-character change", () => {
    const chars = CODE.replace(/-/g, "");
    for (let i = 0; i < chars.length; i++) {
      for (const replacement of ALPHABET) {
        if (replacement === chars[i]) continue;
        const changed = chars.slice(0, i) + replacement + chars.slice(i + 1);
        expect(secretFromRecoveryCode(changed), `position ${i} → ${replacement}`).toBeNull();
      }
    }
  });

  it("rejects wrong lengths and characters outside the alphabet", () => {
    expect(secretFromRecoveryCode(CODE.slice(0, -1))).toBeNull();
    expect(secretFromRecoveryCode(`${CODE}0`)).toBeNull();
    expect(secretFromRecoveryCode(CODE.replace("G", "U"))).toBeNull();
    expect(secretFromRecoveryCode("")).toBeNull();
  });

  it("round-trips random secrets", () => {
    for (let i = 0; i < 50; i++) {
      const secret = generateSecret();
      expect(secret).toHaveLength(16);
      expect(secretFromRecoveryCode(recoveryCodeFromSecret(secret))).toEqual(secret);
    }
  });

  it("packs bits big-endian", () => {
    expect(crockfordEncode(new Uint8Array([0xff]))).toBe("ZW");
    expect(crockfordEncode(new Uint8Array([0, 0, 0, 0, 0]))).toBe("00000000");
  });
});
