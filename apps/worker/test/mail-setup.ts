// Shared setup for the intake and mail tests.

import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { makeApp, newDevice, register, signedRequest, urlOf, type TestDevice } from "./helpers.ts";

export const MIME = [
  "From: Lakeside Internet <billing@lakeside.example>",
  "To: alex@example.invalid",
  "Subject: Ihre Rechnung RE-2026-1207",
  "Message-ID: <test@lakeside.example>",
  "MIME-Version: 1.0",
  'Content-Type: multipart/mixed; boundary="b"',
  "",
  "--b",
  "Content-Type: text/plain; charset=utf-8",
  "",
  "Ihre Rechnung von Lakeside finden Sie im Anhang.",
  "--b",
  'Content-Type: application/pdf; name="RE-2026-1207.pdf"',
  "Content-Transfer-Encoding: 8bit",
  "",
  "%PDF-1.4 a fictional invoice",
  "--b--",
  "",
].join("\r\n");

export function message(raw: Uint8Array, to: string, rawSize = raw.byteLength) {
  const rejects: string[] = [];
  const msg = {
    from: "billing@lakeside.example",
    to,
    raw: new Response(raw).body,
    rawSize,
    headers: new Headers(),
    setReject: (reason: string) => {
      rejects.push(reason);
    },
    forward: () => Promise.reject(new Error("not used")),
    reply: () => Promise.reject(new Error("not used")),
    canBeForwarded: false,
  } as unknown as ForwardableEmailMessage;
  return { msg, rejects };
}

export async function setup(opts: { fetch?: (url: string) => number; clockMs?: number } = {}) {
  const clock = { ms: opts.clockMs ?? Date.now() };
  const pushes: string[] = [];
  const ctx = makeApp({
    clock,
    fetch: (input) => {
      const url = urlOf(input);
      pushes.push(url);
      return Promise.resolve(new Response(null, { status: opts.fetch?.(url) ?? 201 }));
    },
  });
  const device = await newDevice();
  await register(ctx.call, device, clock.ms);
  const signed = async (method: string, path: string, body?: unknown) =>
    ctx.call(await signedRequest(device, method, path, body, { nowMs: clock.ms }));
  const address = async (): Promise<string> =>
    (await (await signed("POST", "/api/intake")).json<{ address: string }>()).address;
  const deliver = async (raw: Uint8Array, to: string, rawSize?: number) => {
    const { msg, rejects } = message(raw, to, rawSize);
    const exec = createExecutionContext();
    await ctx.app.email(msg, env, exec);
    await waitOnExecutionContext(exec);
    return rejects;
  };
  return { ...ctx, device, clock, pushes, signed, address, deliver };
}

export async function mailRows(device: TestDevice) {
  return (
    await env.DB.prepare("SELECT id, size, received_at FROM mail WHERE device_id = ?1")
      .bind(device.id)
      .all<{ id: string; size: number; received_at: number }>()
  ).results;
}
