import { createExecutionContext } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/index.ts";

const NOW = Date.UTC(2026, 11, 20, 9, 0, 0);
const app = createApp({ fetch: () => Promise.reject(new Error("no network")), now: () => NOW });

async function call(path: string, init?: RequestInit): Promise<Response> {
  return app.fetch(new Request(`http://unpile.test${path}`, init), env, createExecutionContext());
}

describe("health and config", () => {
  it("runs with the test bindings, not the production vars", () => {
    expect(env.ENVIRONMENT).toBe("test");
    expect(env.MODEL_PROVIDER).toBe("fixture");
  });

  it("answers /api/health with the version", async () => {
    const res = await exports.default.fetch("http://unpile.test/api/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, version: "0.0.0" });
  });

  it("answers /api/config with the SPEC §4.4 shape", async () => {
    const res = await call("/api/config");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({
      version: "0.0.0",
      serverTime: NOW / 1000,
      turnstileSiteKey: "",
      vapidPublicKey: env.VAPID_PUBLIC_KEY,
      intakeEnabled: true,
      limits: { maxTextChars: 12000, maxFileBytes: 20971520, maxPages: 10, deviceDailyDocs: 20 },
    });
  });

  it("reports the real server time from the default export", async () => {
    const res = await exports.default.fetch("http://unpile.test/api/config");
    const body: { serverTime: number } = await res.json();
    expect(Math.abs(body.serverTime - Date.now() / 1000)).toBeLessThan(5);
  });

  it("returns a not_found body for unknown API routes", async () => {
    const res = await call("/api/nope");
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "not_found", message: "Not found." });
  });

  it("adds the API headers to every API response", async () => {
    for (const path of ["/api/health", "/api/config", "/api/nope"]) {
      const res = await call(path);
      expect(res.headers.get("cache-control")).toBe("no-store");
      expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    }
  });
});
