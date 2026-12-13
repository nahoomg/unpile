import { describe, expect, it } from "vitest";
import { referenceMatches } from "../../src/parse/reference.ts";

describe("AC4.3 reference matching", () => {
  it("AC4.3 4471-0093 matches Reference: 4471-0093", () => {
    expect(referenceMatches("4471-0093", "Reference: 4471-0093")).toBe(true);
  });

  it("AC4.3 44710093 matches Reference: 4471-0093", () => {
    expect(referenceMatches("44710093", "Reference: 4471-0093")).toBe(true);
  });

  it("AC4.3 4471-0094 doesn't match Reference: 4471-0093", () => {
    expect(referenceMatches("4471-0094", "Reference: 4471-0093")).toBe(false);
  });

  it("AC4.3 RE-2026-1207 matches Verwendungszweck: RE-2026-1207", () => {
    expect(referenceMatches("RE-2026-1207", "Verwendungszweck: RE-2026-1207")).toBe(true);
  });
});
