// Method and path routing with `:params`, the request body limit, and the per-route auth mode.

import type { Config } from "./env.ts";
import { ApiError } from "./errors.ts";

export interface Deps {
  /** Every outbound HTTP request goes through this. */
  fetch: (input: Request | string | URL, init?: RequestInit) => Promise<Response>;
  /** Milliseconds since the epoch. */
  now: () => number;
  /** Tests shorten the Gemini timeout (default 25 s). */
  geminiTimeoutMs?: number;
}

export interface Device {
  id: string;
  signKey: JsonWebKey;
  hpkeKey: Uint8Array;
  lastSeenAt: number;
  pushEndpoint: string | null;
}

export interface Ctx {
  req: Request;
  url: URL;
  env: Env;
  cfg: Config;
  deps: Deps;
  exec: ExecutionContext;
  params: Record<string, string>;
  /** The raw request body, already read and limited to 64 KiB. */
  body: Uint8Array;
}

export interface AuthedCtx extends Ctx {
  device: Device;
}

/** `none`: public. `device`: needs a valid signature from a registered device (SPEC §4.2). */
export type AuthMode = "none" | "device";

type Handler = (c: AuthedCtx) => Promise<Response>;
type PublicHandler = (c: Ctx) => Promise<Response>;

type RouteEntry =
  | { method: string; parts: string[]; auth: "none"; handler: PublicHandler }
  | { method: string; parts: string[]; auth: "device"; handler: Handler };

type Match =
  | { auth: "none"; handler: PublicHandler; params: Record<string, string> }
  | { auth: "device"; handler: Handler; params: Record<string, string> };

export const MAX_BODY_BYTES = 64 * 1024;

export class Router {
  private readonly routes: RouteEntry[] = [];

  public(method: string, pattern: string, handler: PublicHandler): this {
    this.routes.push({ method, parts: split(pattern), auth: "none", handler });
    return this;
  }

  signed(method: string, pattern: string, handler: Handler): this {
    this.routes.push({ method, parts: split(pattern), auth: "device", handler });
    return this;
  }

  match(method: string, path: string): Match | null {
    const parts = split(path);
    for (const route of this.routes) {
      if (route.method !== method || route.parts.length !== parts.length) continue;
      const params: Record<string, string> = {};
      let ok = true;
      for (let i = 0; i < parts.length; i++) {
        const want = route.parts[i] ?? "";
        const got = parts[i] ?? "";
        if (want.startsWith(":")) {
          let value: string;
          try {
            value = decodeURIComponent(got);
          } catch {
            ok = false;
            break;
          }
          if (value === "") {
            ok = false;
            break;
          }
          params[want.slice(1)] = value;
        } else if (want !== got) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      return route.auth === "none"
        ? { auth: "none", handler: route.handler, params }
        : { auth: "device", handler: route.handler, params };
    }
    return null;
  }
}

function split(path: string): string[] {
  return path.split("/").filter((p) => p !== "");
}

/** Reads a request body up to `limit` bytes; more is `payload_too_large`. */
export async function readBody(req: Request, limit = MAX_BODY_BYTES): Promise<Uint8Array> {
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > limit) throw new ApiError("payload_too_large");
  if (req.body === null) return new Uint8Array(0);
  const reader = (req.body as ReadableStream<Uint8Array>).getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel();
      throw new ApiError("payload_too_large");
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let o = 0;
  for (const chunk of chunks) {
    out.set(chunk, o);
    o += chunk.byteLength;
  }
  return out;
}

/** Parses a JSON body. Invalid JSON is `bad_request`. */
export function parseJson(body: Uint8Array): unknown {
  try {
    return JSON.parse(
      new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(body),
    ) as unknown;
  } catch {
    throw new ApiError("bad_request");
  }
}
