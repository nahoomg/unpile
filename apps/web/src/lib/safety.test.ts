import eslintConfig from "../../../../eslint.config.js?raw";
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
