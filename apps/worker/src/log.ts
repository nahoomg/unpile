// The only place the Worker writes logs. Each event is one JSON line whose fields are numbers,
// booleans or fixed enum strings, so letter content can never reach the logs (SPEC §9.3).

import type { ErrorCode } from "./errors.ts";

export type LogEventName =
  | "request.error"
  | "extract.ok"
  | "extract.failed"
  | "register.ok"
  | "push.sent"
  | "push.rejected"
  | "push.expired"
  | "push.retry"
  | "cron.run"
  | "mail.accepted"
  | "mail.rejected";

export type LogEnum =
  | ErrorCode
  | "gemini"
  | "fixture"
  | "http"
  | "timeout"
  | "network"
  | "finish_reason"
  | "bad_json"
  | "unknown_address"
  | "too_large"
  | "mailbox_full"
  | "reminder"
  | "newmail";

export type LogValue = number | boolean | LogEnum;

export const log = {
  event(name: LogEventName, fields: Record<string, LogValue> = {}): void {
    console.log(JSON.stringify({ event: name, ...fields }));
  },
};
