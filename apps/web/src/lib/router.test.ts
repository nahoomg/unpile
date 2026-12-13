import { describe, expect, it } from "vitest";
import { href, parseHash } from "./router.ts";

describe("hash router", () => {
  it("parses every route", () => {
    expect(parseHash("")).toEqual({ name: "home" });
    expect(parseHash("#/")).toEqual({ name: "home" });
    expect(parseHash("#/settings")).toEqual({ name: "settings" });
    expect(parseHash("#/privacy")).toEqual({ name: "privacy" });
    expect(parseHash("#/restore")).toEqual({ name: "restore" });
    expect(parseHash("#/item/6f1c2a9e-0d4b")).toEqual({ name: "item", id: "6f1c2a9e-0d4b" });
  });

  it("rejects unknown paths and odd item ids", () => {
    expect(parseHash("#/nope")).toEqual({ name: "notfound" });
    expect(parseHash("#/item/<script>")).toEqual({ name: "notfound" });
  });

  it("builds hrefs that parse back", () => {
    for (const hash of ["#/", "#/settings", "#/privacy", "#/restore", "#/item/abc"]) {
      expect(href(parseHash(hash))).toBe(hash);
    }
  });
});
