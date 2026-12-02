// Error bodies (SPEC §4.3): { error, message } plus retryAfter where noted.

export type ErrorCode =
  | "bad_request"
  | "bad_endpoint"
  | "bad_signature"
  | "stale_time"
  | "unknown_device"
  | "turnstile_failed"
  | "not_found"
  | "conflict"
  | "no_push"
  | "payload_too_large"
  | "device_quota"
  | "too_many"
  | "misconfigured"
  | "model_bad_output"
  | "budget_exhausted"
  | "model_unavailable";

const STATUS: Record<ErrorCode, number> = {
  bad_request: 400,
  bad_endpoint: 400,
  bad_signature: 401,
  stale_time: 401,
  unknown_device: 401,
  turnstile_failed: 403,
  not_found: 404,
  conflict: 409,
  no_push: 409,
  payload_too_large: 413,
  device_quota: 429,
  too_many: 429,
  misconfigured: 500,
  model_bad_output: 502,
  budget_exhausted: 503,
  model_unavailable: 503,
};

const MESSAGES: Record<ErrorCode, string> = {
  bad_request: "The request was not valid.",
  bad_endpoint: "This push endpoint is not allowed.",
  bad_signature: "The request signature is not valid.",
  stale_time: "The request time is too far from the server's clock.",
  unknown_device: "This device is not registered.",
  turnstile_failed: "The bot check failed.",
  not_found: "Not found.",
  conflict: "This key is already registered with a different encryption key.",
  no_push: "Turn on notifications before setting reminders.",
  payload_too_large: "The request is too large.",
  device_quota: "This device has used today's AI readings.",
  too_many: "This device has too many reminders.",
  misconfigured: "The server is not configured for this.",
  model_bad_output: "The AI returned an answer Unpile could not use.",
  budget_exhausted: "AI reading is paused for today.",
  model_unavailable: "The AI service is unavailable right now.",
};

export const API_HEADERS: Readonly<Record<string, string>> = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly retryAfter: number | undefined;

  constructor(code: ErrorCode, options: { retryAfter?: number } = {}) {
    super(code);
    this.code = code;
    this.retryAfter = options.retryAfter;
  }
}

export function statusOf(code: ErrorCode): number {
  return STATUS[code];
}

export function errorResponse(code: ErrorCode, retryAfter?: number): Response {
  const body: { error: ErrorCode; message: string; retryAfter?: number } = {
    error: code,
    message: MESSAGES[code],
  };
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (retryAfter !== undefined) {
    body.retryAfter = retryAfter;
    headers["Retry-After"] = String(retryAfter);
  }
  return new Response(JSON.stringify(body), { status: STATUS[code], headers });
}

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export function noContent(): Response {
  return new Response(null, { status: 204 });
}

/** Seconds from `nowMs` to the next UTC midnight. */
export function secondsToUtcMidnight(nowMs: number): number {
  const next = new Date(nowMs);
  next.setUTCHours(24, 0, 0, 0);
  return Math.max(1, Math.ceil((next.getTime() - nowMs) / 1000));
}
