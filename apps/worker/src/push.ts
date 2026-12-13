// PUT and DELETE /api/push, and sending one push message with VAPID (SPEC §7.3).

import {
  importVapidPrivateKey,
  isAllowedPushEndpoint,
  parsePushRequest,
  vapidAuthorization,
  vapidJwt,
  type Urgency,
} from "@unpile/core";
import { assertPushConfig, type Config } from "./env.ts";
import { ApiError, noContent } from "./errors.ts";
import { parseJson, type AuthedCtx, type Deps } from "./router.ts";

export async function putPush(c: AuthedCtx): Promise<Response> {
  assertPushConfig(c.cfg);
  const body = parseJson(c.body);
  const endpoint =
    typeof body === "object" && body !== null ? (body as { endpoint?: unknown }).endpoint : null;
  if (typeof endpoint !== "string" || !isAllowedPushEndpoint(endpoint)) {
    throw new ApiError("bad_endpoint");
  }
  const req = parsePushRequest(body);
  if (req === null) throw new ApiError("bad_request");
  await c.env.DB.prepare(
    "UPDATE devices SET push_endpoint = ?1, newmail_payload = ?2 WHERE id = ?3",
  )
    .bind(req.endpoint, req.newMailPayload, c.device.id)
    .run();
  c.device.pushEndpoint = req.endpoint;
  return noContent();
}

export async function deletePush(c: AuthedCtx): Promise<Response> {
  await c.env.DB.batch([
    c.env.DB.prepare(
      "UPDATE devices SET push_endpoint = NULL, newmail_payload = NULL WHERE id = ?1",
    ).bind(c.device.id),
    c.env.DB.prepare("DELETE FROM reminders WHERE device_id = ?1").bind(c.device.id),
  ]);
  c.device.pushEndpoint = null;
  return noContent();
}

/** One VAPID token per audience, reused for a cron run. */
export class VapidSigner {
  private key: Promise<CryptoKey> | null = null;
  private readonly tokens = new Map<string, Promise<string>>();
  private readonly cfg: Config;
  private readonly deps: Deps;

  constructor(cfg: Config, deps: Deps) {
    this.cfg = cfg;
    this.deps = deps;
  }

  token(endpoint: string): Promise<string> {
    const audience = new URL(endpoint).origin;
    let token = this.tokens.get(audience);
    if (token === undefined) {
      this.key ??= importVapidPrivateKey(this.cfg.vapidPrivateJwk);
      const key = this.key;
      token = key.then((k) =>
        vapidJwt(k, audience, this.cfg.vapidSubject, Math.floor(this.deps.now() / 1000)),
      );
      this.tokens.set(audience, token);
    }
    return token;
  }
}

/** Sends one encrypted message. Returns the HTTP status, or 0 for a network error. */
export async function sendPush(
  cfg: Config,
  deps: Deps,
  signer: VapidSigner,
  endpoint: string,
  payload: Uint8Array,
  ttl: number,
  urgency: Urgency,
): Promise<number> {
  // The allowlist runs before every outbound request, not only when the endpoint is stored.
  if (!isAllowedPushEndpoint(endpoint)) return 400;
  try {
    const res = await deps.fetch(endpoint, {
      method: "POST",
      headers: {
        TTL: String(ttl),
        Urgency: urgency,
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        Authorization: vapidAuthorization(await signer.token(endpoint), cfg.vapidPublicKey),
      },
      body: Uint8Array.from(payload),
    });
    await res.body?.cancel();
    return res.status;
  } catch {
    return 0;
  }
}
