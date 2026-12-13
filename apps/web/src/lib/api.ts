// The API client: /api/config on first need, the server-time offset, and signed requests.

import {
  HEADER_DEVICE,
  HEADER_SIGNATURE,
  HEADER_TIME,
  parseConfigResponse,
  parseErrorBody,
  signRequest,
  utf8,
  type ConfigResponse,
} from "@unpile/core";
import { getIdentity, getSettings, updateSettings } from "./db.ts";

/** An API error with its §4.3 code, or `network` when the request never got an answer. */
export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly retryAfter: number | undefined;

  constructor(code: string, status: number, retryAfter?: number) {
    super(code);
    this.code = code;
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

let config: ConfigResponse | null = null;

async function send(path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(path, { ...init, cache: "no-store", credentials: "omit" });
  } catch {
    throw new ApiError("network", 0);
  }
}

async function failure(res: Response): Promise<ApiError> {
  const body = parseErrorBody(await res.json().catch(() => null));
  return new ApiError(body?.error ?? `http_${res.status}`, res.status, body?.retryAfter);
}

/** Fetches /api/config once (or again with `force`), and records the server-time offset. */
export async function getConfig(force = false): Promise<ConfigResponse> {
  if (config !== null && !force) return config;
  const before = Date.now();
  const res = await send("/api/config", { method: "GET" });
  if (!res.ok) throw await failure(res);
  const parsed = parseConfigResponse(await res.json().catch(() => null));
  if (parsed === null) throw new ApiError("bad_response", res.status);
  const deviceNow = (before + Date.now()) / 2000;
  await updateSettings({ serverTimeOffset: Math.round(parsed.serverTime - deviceNow) });
  config = parsed;
  return parsed;
}

export function forgetConfig(): void {
  config = null;
}

/** The server's clock in Unix seconds, from the device clock and the last known offset. */
export async function serverNow(): Promise<number> {
  const { serverTimeOffset } = await getSettings();
  return Math.floor(Date.now() / 1000 + serverTimeOffset);
}

type Body = Uint8Array | object | undefined;

function encode(body: Body): Uint8Array {
  if (body === undefined) return new Uint8Array();
  if (body instanceof Uint8Array) return body;
  return utf8(JSON.stringify(body));
}

/** Makes a signed request as this device. Retries once after refreshing the clock offset. */
export async function signedFetch(
  method: string,
  path: string,
  body?: Body,
  opts: { allowUnregistered?: boolean } = {},
): Promise<Response> {
  const identity = await getIdentity();
  if (identity === null) throw new ApiError("no_identity", 0);
  if (identity.registeredAt === null && opts.allowUnregistered !== true) {
    throw new ApiError("not_registered", 0);
  }
  if (config === null) await getConfig();
  const bytes = encode(body);
  for (let attempt = 0; ; attempt++) {
    const time = String(await serverNow());
    const signature = await signRequest(identity.signPrivate, method, path, time, bytes);
    const headers: Record<string, string> = {
      [HEADER_DEVICE]: identity.deviceId,
      [HEADER_TIME]: time,
      [HEADER_SIGNATURE]: signature,
    };
    const init: RequestInit = { method, headers };
    if (bytes.length > 0) {
      headers["Content-Type"] = "application/json";
      init.body = Uint8Array.from(bytes);
    }
    const res = await send(path, init);
    if (res.ok) return res;
    const error = await failure(res);
    if (error.code === "stale_time" && attempt === 0) {
      await getConfig(true);
      continue;
    }
    throw error;
  }
}

export async function signedJson<T>(
  method: string,
  path: string,
  parse: (value: unknown) => T | null,
  body?: Body,
): Promise<T> {
  const res = await signedFetch(method, path, body);
  const parsed = parse(await res.json().catch(() => null));
  if (parsed === null) throw new ApiError("bad_response", res.status);
  return parsed;
}
