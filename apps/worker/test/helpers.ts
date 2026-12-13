import {
  deriveKeyMaterial,
  deviceIdFromPublicKey,
  encryptPushPayload,
  generateSecret,
  HEADER_DEVICE,
  HEADER_SIGNATURE,
  HEADER_TIME,
  importDeviceKeys,
  publicJwkFromRaw,
  signRequest,
  toB64u,
  utf8,
  type DeviceKeys,
  type KeyMaterial,
} from "@unpile/core";
import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { createApp, type Deps } from "../src/index.ts";

export const ORIGIN = "http://unpile.test";

export interface TestDevice {
  id: string;
  material: KeyMaterial;
  keys: DeviceKeys;
}

export async function newDevice(): Promise<TestDevice> {
  const material = deriveKeyMaterial(generateSecret());
  return {
    id: deviceIdFromPublicKey(material.signPublic),
    material,
    keys: await importDeviceKeys(material),
  };
}

export interface Clock {
  ms: number;
}

export type FetchFn = Deps["fetch"];

export interface AppOptions {
  clock?: Clock;
  fetch?: FetchFn;
  env?: Partial<Env>;
  geminiTimeoutMs?: number;
}

export function makeApp(opts: AppOptions = {}): {
  call: (req: Request) => Promise<Response>;
  app: ReturnType<typeof createApp>;
  env: Env;
  clock: Clock;
} {
  const clock = opts.clock ?? { ms: Date.now() };
  const app = createApp({
    fetch: opts.fetch ?? (() => Promise.reject(new Error("no network in tests"))),
    now: () => clock.ms,
    ...(opts.geminiTimeoutMs === undefined ? {} : { geminiTimeoutMs: opts.geminiTimeoutMs }),
  });
  const testEnv = { ...env, ...opts.env } as Env;
  return {
    app,
    env: testEnv,
    clock,
    call: async (req) => {
      const exec = createExecutionContext();
      const res = await app.fetch(req, testEnv, exec);
      await waitOnExecutionContext(exec);
      return res;
    },
  };
}

export async function signedRequest(
  device: TestDevice,
  method: string,
  path: string,
  body?: unknown,
  opts: { timeS?: number; nowMs?: number; rawBody?: Uint8Array } = {},
): Promise<Request> {
  const bytes =
    opts.rawBody ?? (body === undefined ? new Uint8Array() : utf8(JSON.stringify(body)));
  const time = String(opts.timeS ?? Math.floor((opts.nowMs ?? Date.now()) / 1000));
  const signature = await signRequest(device.keys.signPrivate, method, path, time, bytes);
  const headers: Record<string, string> = {
    [HEADER_DEVICE]: device.id,
    [HEADER_TIME]: time,
    [HEADER_SIGNATURE]: signature,
  };
  if (bytes.length > 0) headers["content-type"] = "application/json";
  const init: RequestInit = { method, headers };
  if (bytes.length > 0) init.body = bytes;
  return new Request(`${ORIGIN}${path}`, init);
}

export function registrationBody(device: TestDevice, token = "dev-skip"): unknown {
  return {
    signKey: publicJwkFromRaw(device.material.signPublic),
    hpkeKey: toB64u(device.material.hpkePublic),
    turnstileToken: token,
  };
}

export async function register(
  call: (req: Request) => Promise<Response>,
  device: TestDevice,
  nowMs = Date.now(),
): Promise<Response> {
  return call(
    await signedRequest(device, "POST", "/api/devices", registrationBody(device), { nowMs }),
  );
}

/** A subscription's keys, as the browser would hold them. */
export async function uaKeys(): Promise<{ publicRaw: Uint8Array; auth: Uint8Array }> {
  const pair = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, [
    "deriveBits",
  ])) as CryptoKeyPair;
  const publicRaw = new Uint8Array(
    (await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer,
  );
  return { publicRaw, auth: crypto.getRandomValues(new Uint8Array(16)) };
}

export async function pushMessage(text = '{"v":1,"kind":"test","title":"Unpile","body":"Hi"}') {
  const ua = await uaKeys();
  return toB64u(await encryptPushPayload(utf8(text), ua.publicRaw, ua.auth));
}

export function urlOf(input: Request | string | URL): string {
  if (typeof input === "string") return input;
  return input instanceof URL ? input.href : input.url;
}

export const FCM = "https://fcm.googleapis.com/fcm/send/test-endpoint";
