import { describe, expect, it } from "vitest";
import { fromB64u, fromHex, toB64u, toHex } from "../src/b64.ts";

describe("base64url", () => {
  it("round-trips every length from 0 to 64", () => {
    for (let n = 0; n <= 64; n++) {
      const bytes = new Uint8Array(n).map((_, i) => (i * 37 + n) & 0xff);
      expect(fromB64u(toB64u(bytes))).toEqual(bytes);
    }
  });

  it("matches Node's base64url and never pads", () => {
    const bytes = new Uint8Array(256).map((_, i) => i);
    for (let n = 0; n < 10; n++) {
      const slice = bytes.slice(n * 7, n * 7 + n + 1);
      const encoded = toB64u(slice);
      expect(encoded).toBe(Buffer.from(slice).toString("base64url"));
      expect(encoded).not.toContain("=");
    }
  });

  it("uses the URL-safe alphabet", () => {
    const encoded = toB64u(new Uint8Array([0xfb, 0xff, 0xbf]));
    expect(encoded).toBe("-_-_");
    expect(encoded).not.toMatch(/[+/]/);
  });

  it("rejects characters outside the alphabet", () => {
    expect(() => fromB64u("ab+c")).toThrow();
    expect(() => fromB64u("ab=")).toThrow();
    expect(() => fromB64u("a")).toThrow();
  });

  it("converts hex both ways", () => {
    expect(toHex(fromHex("00ff10"))).toBe("00ff10");
    expect(() => fromHex("0g")).toThrow();
  });
});
