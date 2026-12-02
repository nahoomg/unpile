import { parseExtraction, utf8 } from "@unpile/core";
import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import bill from "../../../fixtures/model/brightwater-bill.json";
import newBank from "../../../fixtures/model/brightwater-new-bank.json";
import reminder from "../../../fixtures/model/brightwater-reminder.json";
import harbor from "../../../fixtures/model/harbor-dental.json";
import lakeside from "../../../fixtures/model/lakeside-invoice.json";
import { LETTERS } from "../../../packages/core/test/letters.ts";
import { makeApp, newDevice, register, signedRequest, urlOf, type FetchFn } from "./helpers.ts";

const GEMINI_ENV = { MODEL_PROVIDER: "gemini", GEMINI_API_KEY: "test-key-not-real" };

function geminiOk(result: unknown): Response {
  return Response.json({
    candidates: [{ content: { parts: [{ text: JSON.stringify(result) }] }, finishReason: "STOP" }],
    usageMetadata: { promptTokenCount: 2100, candidatesTokenCount: 300, thoughtsTokenCount: 50 },
  });
}

async function setup(opts: { fetch?: FetchFn; env?: Partial<Env>; nowMs?: number } = {}) {
  const clock = { ms: opts.nowMs ?? Date.now() };
  const ctx = makeApp({
    clock,
    env: opts.env ?? {},
    geminiTimeoutMs: 50,
    ...(opts.fetch ? { fetch: opts.fetch } : {}),
  });
  const device = await newDevice();
  // Register with the test settings, so production overrides only apply to extraction.
  await register(makeApp({ clock }).call, device, clock.ms);
  const extract = async (text: string, extra: Record<string, unknown> = {}) =>
    ctx.call(
      await signedRequest(
        device,
        "POST",
        "/api/extract",
        { text, locale: "en", source: "file", ...extra },
        { nowMs: clock.ms },
      ),
    );
  return { ...ctx, device, extract };
}

async function usage(day: string, deviceId: string) {
  const global = await env.DB.prepare("SELECT nano_usd, docs FROM usage_global WHERE day = ?1")
    .bind(day)
    .first<{ nano_usd: number; docs: number }>();
  const device = await env.DB.prepare(
    "SELECT docs FROM usage_device WHERE day = ?1 AND device_id = ?2",
  )
    .bind(day, deviceId)
    .first<{ docs: number }>();
  return { global, deviceDocs: device?.docs ?? 0 };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("AC3.1 fixture model", () => {
  const cases = [
    ["brightwater-bill", bill],
    ["brightwater-new-bank", newBank],
    ["brightwater-reminder", reminder],
    ["harbor-dental", harbor],
    ["lakeside-invoice", lakeside],
  ] as const;
  for (const [name, file] of cases) {
    it(`AC3.1 returns the ${name} result, which passes parseExtraction`, async () => {
      const { extract } = await setup();
      const res = await extract(LETTERS[name]);
      expect(res.status).toBe(200);
      const body = await res.json<{ result: unknown; usage: unknown }>();
      expect(body.result).toEqual(file.result);
      expect(parseExtraction(body.result).ok).toBe(true);
      expect(body.usage).toEqual({ inputTokens: 0, outputTokens: 0 });
    });
  }

  it("AC3.1 returns the no-match result for unknown text", async () => {
    const { extract } = await setup();
    const res = await extract("A letter nobody wrote a fixture for.");
    expect(await res.json()).toMatchObject({
      result: {
        language: "other",
        documentType: "other",
        summary: "No fixture matched this text.",
        actions: [],
      },
    });
  });
});

describe("AC3.2 Gemini call", () => {
  it("AC3.2 sends the §5.2 request with the key only in the header", async () => {
    const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
    const { extract } = await setup({
      env: { ...GEMINI_ENV, GEMINI_MODEL: "gemini-test-model" },
      fetch: (input, init) => {
        calls.push({ url: urlOf(input), init });
        return Promise.resolve(geminiOk(bill.result));
      },
    });
    const res = await extract(LETTERS["brightwater-bill"]);
    expect(res.status).toBe(200);
    expect(calls).toHaveLength(1);
    const call = calls[0];
    expect(call?.url).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-test-model:generateContent",
    );
    expect(call?.url).not.toContain("test-key-not-real");
    const headers = new Headers(call?.init?.headers);
    expect(headers.get("x-goog-api-key")).toBe("test-key-not-real");
    const sent = JSON.parse(call?.init?.body as string) as {
      generationConfig: { maxOutputTokens: number; responseFormat: unknown };
      contents: Array<{ parts: Array<{ text: string }> }>;
    };
    expect(sent.generationConfig.maxOutputTokens).toBe(1200);
    expect(sent.contents[0]?.parts[0]?.text).toContain("<letter>\nBrightwater Utilities Ltd");
  });
});

describe("AC3.3 budget", () => {
  it("AC3.3 refuses a reservation that would exceed the budget, without calling the model", async () => {
    let calls = 0;
    const { extract, clock, device } = await setup({
      env: GEMINI_ENV,
      fetch: () => {
        calls++;
        return Promise.resolve(geminiOk(bill.result));
      },
    });
    const day = new Date(clock.ms).toISOString().slice(0, 10);
    await env.DB.prepare(
      "INSERT OR REPLACE INTO usage_global (day, nano_usd, docs) VALUES (?1, ?2, 0)",
    )
      .bind(day, 500_000_000 - 1_000_000)
      .run();
    const res = await extract(LETTERS["brightwater-bill"]);
    expect(res.status).toBe(503);
    const body = await res.json<{ error: string; retryAfter: number }>();
    expect(body.error).toBe("budget_exhausted");
    expect(body.retryAfter).toBeGreaterThan(0);
    expect(calls).toBe(0);
    expect((await usage(day, device.id)).deviceDocs).toBe(0);
    await env.DB.prepare("DELETE FROM usage_global WHERE day = ?1").bind(day).run();
  });

  it("AC3.3 replaces the reservation with the actual cost after a successful call", async () => {
    const nowMs = Date.UTC(2031, 0, 1, 12);
    const { extract, device } = await setup({
      env: GEMINI_ENV,
      nowMs,
      fetch: () => Promise.resolve(geminiOk(bill.result)),
    });
    const res = await extract(LETTERS["brightwater-bill"]);
    expect(res.status).toBe(200);
    const { global, deviceDocs } = await usage("2031-01-01", device.id);
    expect(global?.nano_usd).toBe(2100 * 300 + 350 * 2500);
    expect(global?.docs).toBe(1);
    expect(deviceDocs).toBe(1);
  });

  it("AC3.3 refunds the reservation after a failed call", async () => {
    const nowMs = Date.UTC(2031, 0, 2, 12);
    const { extract, device } = await setup({
      env: GEMINI_ENV,
      nowMs,
      fetch: () => Promise.resolve(new Response("slow down", { status: 429 })),
    });
    const res = await extract(LETTERS["brightwater-bill"]);
    expect(res.status).toBe(503);
    const { global, deviceDocs } = await usage("2031-01-02", device.id);
    expect(global).toEqual({ nano_usd: 0, docs: 0 });
    expect(deviceDocs).toBe(0);
  });
});

describe("AC3.4 device quota", () => {
  it("AC3.4 refuses a device's 21st extraction in one UTC day", async () => {
    const { extract } = await setup();
    for (let i = 0; i < 20; i++) {
      expect((await extract(`Letter ${i}`)).status, `call ${i + 1}`).toBe(200);
    }
    const res = await extract("Letter 21");
    expect(res.status).toBe(429);
    const body = await res.json<{ error: string; retryAfter: number }>();
    expect(body.error).toBe("device_quota");
    expect(body.retryAfter).toBeGreaterThan(0);
    expect(body.retryAfter).toBeLessThanOrEqual(86400);
  });
});

describe("AC3.5 model failures", () => {
  const scenarios: Array<{ name: string; fetch: () => FetchFn; error: string; calls: number }> = [
    {
      name: "HTTP 429",
      fetch: () => () => Promise.resolve(new Response("quota", { status: 429 })),
      error: "model_unavailable",
      calls: 1,
    },
    {
      name: "5xx twice",
      fetch: () => () => Promise.resolve(new Response("oops", { status: 500 })),
      error: "model_unavailable",
      calls: 2,
    },
    {
      name: "a timeout",
      fetch: () => (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(init.signal?.reason as Error);
          });
        }),
      error: "model_unavailable",
      calls: 1,
    },
    {
      name: "finish reason MAX_TOKENS",
      fetch: () => () =>
        Promise.resolve(
          Response.json({
            candidates: [{ content: { parts: [{ text: "{" }] }, finishReason: "MAX_TOKENS" }],
          }),
        ),
      error: "model_bad_output",
      calls: 1,
    },
    {
      name: "bad JSON",
      fetch: () => () =>
        Promise.resolve(
          Response.json({
            candidates: [{ content: { parts: [{ text: "not json" }] }, finishReason: "STOP" }],
          }),
        ),
      error: "model_bad_output",
      calls: 1,
    },
  ];
  for (const scenario of scenarios) {
    it(`AC3.5 maps ${scenario.name} to ${scenario.error} and refunds`, async () => {
      let calls = 0;
      const inner = scenario.fetch();
      const nowMs = Date.UTC(2031, 1, 1 + scenarios.indexOf(scenario), 12);
      const { extract, device } = await setup({
        env: GEMINI_ENV,
        nowMs,
        fetch: (input, init) => {
          calls++;
          return inner(input, init);
        },
      });
      const res = await extract("Some letter");
      expect(await res.json()).toMatchObject({ error: scenario.error });
      expect(res.status).toBe(scenario.error === "model_unavailable" ? 503 : 502);
      expect(calls).toBe(scenario.calls);
      const day = new Date(nowMs).toISOString().slice(0, 10);
      const { global, deviceDocs } = await usage(day, device.id);
      expect(global?.nano_usd ?? 0).toBe(0);
      expect(deviceDocs).toBe(0);
    });
  }
});

describe("AC3.6 nothing about the letter reaches the logs", () => {
  it("AC3.6 logs only log.event records, without the marker", async () => {
    const lines: string[] = [];
    for (const method of ["log", "info", "warn", "error", "debug"] as const) {
      vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
        lines.push(args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" "));
      });
    }
    const { extract } = await setup();
    const res = await extract(`${LETTERS["brightwater-bill"]}\nMARKER-7f3a`);
    expect(res.status).toBe(200);
    const failing = await setup({
      env: GEMINI_ENV,
      fetch: () => Promise.resolve(new Response("MARKER-7f3a", { status: 400 })),
    });
    expect((await failing.extract("MARKER-7f3a letter")).status).toBe(503);
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      expect(line).not.toContain("MARKER-7f3a");
      const record = JSON.parse(line) as Record<string, unknown>;
      expect(typeof record.event).toBe("string");
      for (const value of Object.values(record)) {
        expect(["string", "number", "boolean"]).toContain(typeof value);
      }
    }
  });
});

describe("extract validation", () => {
  it("rejects text over 12,000 characters with 413", async () => {
    const { extract } = await setup();
    const res = await extract("x".repeat(12_001));
    expect(res.status).toBe(413);
  });

  it("rejects a bad locale or source", async () => {
    const { extract } = await setup();
    expect((await extract("text", { locale: "fr" })).status).toBe(400);
    expect((await extract("text", { source: "fax" })).status).toBe(400);
  });

  it("rejects a body over 64 KiB", async () => {
    const { call, device } = await setup();
    const raw = utf8(JSON.stringify({ text: "x".repeat(70_000), locale: "en", source: "file" }));
    const res = await call(
      await signedRequest(device, "POST", "/api/extract", undefined, { rawBody: raw }),
    );
    expect(res.status).toBe(413);
  });
});

describe("AC7.7 production guardrails for extraction", () => {
  it("AC7.7 refuses the fixture model in production", async () => {
    const { extract } = await setup({ env: { ENVIRONMENT: "production" } });
    const res = await extract("Some letter");
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ error: "misconfigured" });
  });

  it("AC7.7 refuses Gemini without a key in production", async () => {
    const { extract } = await setup({
      env: { ENVIRONMENT: "production", MODEL_PROVIDER: "gemini", GEMINI_API_KEY: "" },
    });
    expect((await extract("Some letter")).status).toBe(500);
  });
});
