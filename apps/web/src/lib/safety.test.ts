import eslintConfig from "../../../../eslint.config.js?raw";
import serviceWorker from "../sw.ts?raw";
import { S } from "./strings.ts";
import reading from "../sample/brightwater-bill.reading.json";
import fixture from "../../../../fixtures/model/brightwater-bill.json";
import { describe, expect, it } from "vitest";

describe("AC4.9 untrusted text renders as text", () => {
  it("AC4.9 lint fails on Svelte raw-HTML tags", () => {
    expect(eslintConfig).toMatch(/"svelte\/no-at-html-tags":\s*"error"/);
  });
});

describe("the sample's saved reading", () => {
  it("stays equal to the bill fixture's model result", () => {
    expect(reading).toEqual(fixture.result);
  });
});

describe("user-visible strings", () => {
  it("keeps the service worker's notification text in strings.ts", () => {
    expect(serviceWorker).toContain("S.pushFallbackTitle");
    expect(serviceWorker).not.toContain(S.pushFallbackBody);
  });
});
