// API types and validators shared by the app and the Worker (SPEC §4.1, §4.4).
// Validators return the typed value or null, and ignore unknown fields.

import { fromB64u } from "./b64.ts";
import type { Usage } from "./gemini.ts";
import type { Locale } from "./prompt.ts";
import type { Extraction } from "./schema.ts";
import { parseExtraction } from "./validate.ts";
import { isP256Point, rawFromPublicJwk, type PublicJwk } from "./keys.ts";
import { looksLikePushMessage } from "./webpush.ts";

export interface ErrorBody {
  error: string;
  message: string;
  retryAfter?: number;
}

export interface Limits {
  maxTextChars: number;
  maxFileBytes: number;
  maxPages: number;
  deviceDailyDocs: number;
}

export interface ConfigResponse {
  version: string;
  serverTime: number;
  turnstileSiteKey: string;
  vapidPublicKey: string;
  intakeEnabled: boolean;
  limits: Limits;
}

export interface DevicesRequest {
  signKey: PublicJwk;
  /** base64url of the 65-byte HPKE public key. */
  hpkeKey: string;
  turnstileToken: string;
}

export interface DevicesResponse {
  deviceId: string;
}

export type AiState = "ok" | "low" | "paused";
export type PushState = "none" | "ok" | "expired";

export interface StatusResponse {
  ai: { state: AiState; deviceDocsLeft: number };
  push: { state: PushState };
  intake: { address: string | null };
  mail: { pending: number };
}

export interface PushRequest {
  endpoint: string;
  /** base64url of an RFC 8291 message. */
  newMailPayload: string;
}

export type Urgency = "normal" | "high";

export interface ReminderRequest {
  sendAt: number;
  /** base64url of an RFC 8291 message. */
  payload: string;
  ttl: number;
  urgency: Urgency;
}

export interface RemindersResponse {
  reminders: Array<{ id: string; sendAt: number }>;
}

export interface IntakeResponse {
  address: string;
}

export interface MailListResponse {
  mail: Array<{ id: string; size: number; receivedAt: number }>;
}

export type ExtractSource = "camera" | "file" | "email" | "sample";

export interface ExtractRequest {
  text: string;
  locale: Locale;
  source: ExtractSource;
}

export interface ExtractResponse {
  result: Extraction;
  usage: Usage;
}

export const MAX_TEXT_CHARS = 12_000;
export const MAX_PUSH_MESSAGE_BYTES = 4096;
export const MAX_PUSH_PLAINTEXT_BYTES = 3000;
export const REMINDER_ID = /^[A-Za-z0-9_-]{1,64}$/;
export const MIN_SEND_AT = 1_600_000_000;
export const MAX_SEND_AT = 4_102_444_800;
export const MIN_TTL = 60;
export const MAX_TTL = 2_419_200;
export const MAX_REMINDERS = 200;

type Obj = Record<string, unknown>;

function obj(value: unknown): Obj | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Obj)
    : null;
}

const isInt = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v);
const isStr = (v: unknown): v is string => typeof v === "string";

function b64Bytes(value: unknown): Uint8Array | null {
  if (!isStr(value)) return null;
  try {
    return fromB64u(value);
  } catch {
    return null;
  }
}

/** An encrypted push message of at most 4,096 bytes with an RFC 8188 aes128gcm header. */
export function validPushMessage(value: unknown): Uint8Array | null {
  const bytes = b64Bytes(value);
  if (bytes === null || bytes.length > MAX_PUSH_MESSAGE_BYTES) return null;
  return looksLikePushMessage(bytes) ? bytes : null;
}

/** SPEC §7.3: HTTPS on one of the known push services. */
export function isAllowedPushEndpoint(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username !== "" || url.password !== "") return false;
  if (url.port !== "" && url.port !== "443") return false;
  const host = url.hostname.toLowerCase();
  return (
    host === "fcm.googleapis.com" ||
    host === "web.push.apple.com" ||
    host.endsWith(".push.services.mozilla.com") ||
    host.endsWith(".notify.windows.com")
  );
}

export function parseConfigResponse(value: unknown): ConfigResponse | null {
  const o = obj(value);
  const limits = obj(o?.limits);
  if (o === null || limits === null) return null;
  const { version, serverTime, turnstileSiteKey, vapidPublicKey, intakeEnabled } = o;
  if (!isStr(version) || !isInt(serverTime) || !isStr(turnstileSiteKey)) return null;
  if (!isStr(vapidPublicKey) || typeof intakeEnabled !== "boolean") return null;
  const { maxTextChars, maxFileBytes, maxPages, deviceDailyDocs } = limits;
  if (!isInt(maxTextChars) || !isInt(maxFileBytes) || !isInt(maxPages)) return null;
  if (!isInt(deviceDailyDocs)) return null;
  return {
    version,
    serverTime,
    turnstileSiteKey,
    vapidPublicKey,
    intakeEnabled,
    limits: { maxTextChars, maxFileBytes, maxPages, deviceDailyDocs },
  };
}

export interface ParsedDevicesRequest {
  signKey: PublicJwk;
  signKeyRaw: Uint8Array;
  hpkeKey: Uint8Array;
  turnstileToken: string;
}

export function parseDevicesRequest(value: unknown): ParsedDevicesRequest | null {
  const o = obj(value);
  if (o === null) return null;
  const signKeyRaw = rawFromPublicJwk(o.signKey);
  const hpkeKey = b64Bytes(o.hpkeKey);
  const { turnstileToken } = o;
  if (signKeyRaw === null || hpkeKey === null || !isP256Point(hpkeKey)) return null;
  if (!isStr(turnstileToken) || turnstileToken === "" || turnstileToken.length > 4096) return null;
  const jwk = o.signKey as Obj;
  return {
    signKey: { kty: "EC", crv: "P-256", x: jwk.x as string, y: jwk.y as string },
    signKeyRaw,
    hpkeKey,
    turnstileToken,
  };
}

export function parseDevicesResponse(value: unknown): DevicesResponse | null {
  const o = obj(value);
  return o !== null && isStr(o.deviceId) ? { deviceId: o.deviceId } : null;
}

export function parsePushRequest(
  value: unknown,
): { endpoint: string; newMailPayload: Uint8Array } | null {
  const o = obj(value);
  if (o === null || !isStr(o.endpoint) || o.endpoint.length > 2048) return null;
  const newMailPayload = validPushMessage(o.newMailPayload);
  return newMailPayload === null ? null : { endpoint: o.endpoint, newMailPayload };
}

export function parseReminderRequest(
  value: unknown,
): { sendAt: number; payload: Uint8Array; ttl: number; urgency: Urgency } | null {
  const o = obj(value);
  if (o === null) return null;
  const { sendAt, ttl, urgency } = o;
  if (!isInt(sendAt) || sendAt < MIN_SEND_AT || sendAt > MAX_SEND_AT) return null;
  if (!isInt(ttl) || ttl < MIN_TTL || ttl > MAX_TTL) return null;
  if (urgency !== "normal" && urgency !== "high") return null;
  const payload = validPushMessage(o.payload);
  return payload === null ? null : { sendAt, payload, ttl, urgency };
}

export function parseStatusResponse(value: unknown): StatusResponse | null {
  const o = obj(value);
  const ai = obj(o?.ai);
  const push = obj(o?.push);
  const intake = obj(o?.intake);
  const mail = obj(o?.mail);
  if (ai === null || push === null || intake === null || mail === null) return null;
  if (ai.state !== "ok" && ai.state !== "low" && ai.state !== "paused") return null;
  if (!isInt(ai.deviceDocsLeft)) return null;
  if (push.state !== "none" && push.state !== "ok" && push.state !== "expired") return null;
  if (intake.address !== null && !isStr(intake.address)) return null;
  if (!isInt(mail.pending)) return null;
  return {
    ai: { state: ai.state, deviceDocsLeft: ai.deviceDocsLeft },
    push: { state: push.state },
    intake: { address: intake.address },
    mail: { pending: mail.pending },
  };
}

export function parseRemindersResponse(value: unknown): RemindersResponse | null {
  const o = obj(value);
  if (o === null || !Array.isArray(o.reminders)) return null;
  const reminders: RemindersResponse["reminders"] = [];
  for (const entry of o.reminders) {
    const r = obj(entry);
    if (r === null || !isStr(r.id) || !isInt(r.sendAt)) return null;
    reminders.push({ id: r.id, sendAt: r.sendAt });
  }
  return { reminders };
}

export function parseIntakeResponse(value: unknown): IntakeResponse | null {
  const o = obj(value);
  return o !== null && isStr(o.address) && /^[0-9a-z]{10}@\S+$/.test(o.address)
    ? { address: o.address }
    : null;
}

export function parseMailListResponse(value: unknown): MailListResponse | null {
  const o = obj(value);
  if (o === null || !Array.isArray(o.mail)) return null;
  const mail: MailListResponse["mail"] = [];
  for (const entry of o.mail) {
    const m = obj(entry);
    if (m === null || !isStr(m.id) || !isInt(m.size) || !isInt(m.receivedAt)) return null;
    mail.push({ id: m.id, size: m.size, receivedAt: m.receivedAt });
  }
  return { mail };
}

export function parseErrorBody(value: unknown): ErrorBody | null {
  const o = obj(value);
  if (o === null || !isStr(o.error)) return null;
  const body: ErrorBody = { error: o.error, message: isStr(o.message) ? o.message : "" };
  if (isInt(o.retryAfter)) body.retryAfter = o.retryAfter;
  return body;
}

/** Returns the request, `too_long` for text over 12,000 characters, or null. */
export function parseExtractRequest(value: unknown): ExtractRequest | "too_long" | null {
  const o = obj(value);
  if (o === null || !isStr(o.text)) return null;
  if (o.text.length > MAX_TEXT_CHARS) return "too_long";
  if (o.text.trim() === "") return null;
  const { locale, source } = o;
  if (locale !== "en" && locale !== "de") return null;
  if (source !== "camera" && source !== "file" && source !== "email" && source !== "sample") {
    return null;
  }
  return { text: o.text, locale, source };
}

export function parseExtractResponse(value: unknown): ExtractResponse | null {
  const o = obj(value);
  const usage = obj(o?.usage);
  if (o === null || usage === null) return null;
  const parsed = parseExtraction(o.result);
  if (!parsed.ok || !isInt(usage.inputTokens) || !isInt(usage.outputTokens)) return null;
  return {
    result: parsed.value,
    usage: { inputTokens: usage.inputTokens, outputTokens: usage.outputTokens },
  };
}
