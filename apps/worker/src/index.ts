// The Worker: `/api/*` over HTTP, `email()` for intake, and `scheduled()` for the cron.

import { MAX_TEXT_CHARS, VERSION } from "@unpile/core";
import { requireDevice } from "./auth.ts";
import { runCron } from "./cron.ts";
import { deleteDevice, registerDevice } from "./devices.ts";
import { handleEmail } from "./email.ts";
import { extract } from "./extract.ts";
import { pushConfigured, readConfig } from "./env.ts";
import { API_HEADERS, ApiError, errorResponse, json } from "./errors.ts";
import { createIntake } from "./intake.ts";
import { log } from "./log.ts";
import { deleteMail, getMail, listMail } from "./mail.ts";
import { deletePush, putPush } from "./push.ts";
import { deleteReminder, listReminders, putReminder } from "./reminders.ts";
import { readBody, Router, type Ctx, type Deps } from "./router.ts";
import { getStatus } from "./status.ts";
import { testReminders } from "./test-routes.ts";

export type { Deps } from "./router.ts";

const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_PAGES = 10;

function buildRouter(): Router {
  return new Router()
    .public("GET", "/api/health", () => Promise.resolve(json({ ok: true, version: VERSION })))
    .public("GET", "/api/config", (c) => Promise.resolve(config(c)))
    .public("POST", "/api/devices", registerDevice)
    .public("GET", "/api/__test/reminders", testReminders)
    .signed("GET", "/api/status", getStatus)
    .signed("DELETE", "/api/devices/me", deleteDevice)
    .signed("POST", "/api/extract", extract)
    .signed("PUT", "/api/push", putPush)
    .signed("DELETE", "/api/push", deletePush)
    .signed("GET", "/api/reminders", listReminders)
    .signed("PUT", "/api/reminders/:id", putReminder)
    .signed("DELETE", "/api/reminders/:id", deleteReminder)
    .signed("POST", "/api/intake", createIntake)
    .signed("GET", "/api/mail", listMail)
    .signed("GET", "/api/mail/:id", getMail)
    .signed("DELETE", "/api/mail/:id", deleteMail);
}

function config(c: Ctx): Response {
  return json({
    version: VERSION,
    serverTime: Math.floor(c.deps.now() / 1000),
    turnstileSiteKey: c.cfg.turnstileSiteKey,
    vapidPublicKey: pushConfigured(c.cfg) ? c.cfg.vapidPublicKey : "",
    intakeEnabled: c.cfg.intakeDomain !== "",
    limits: {
      maxTextChars: MAX_TEXT_CHARS,
      maxFileBytes: MAX_FILE_BYTES,
      maxPages: MAX_PAGES,
      deviceDailyDocs: c.cfg.deviceDailyDocs,
    },
  });
}

function withApiHeaders(res: Response): Response {
  const out = new Response(res.body, res);
  for (const [name, value] of Object.entries(API_HEADERS)) out.headers.set(name, value);
  return out;
}

export function createApp(deps: Deps) {
  const router = buildRouter();

  async function handleApi(req: Request, env: Env, exec: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    const match = router.match(req.method, url.pathname);
    if (match === null) return errorResponse("not_found");
    const cfg = readConfig(env);
    try {
      const body = await readBody(req);
      const ctx: Ctx = { req, url, env, cfg, deps, exec, params: match.params, body };
      if (match.auth === "none") return await match.handler(ctx);
      return await match.handler(await requireDevice(ctx));
    } catch (err) {
      if (err instanceof ApiError) return errorResponse(err.code, err.retryAfter);
      log.event("request.error", {});
      return errorResponse("misconfigured");
    }
  }

  return {
    async fetch(req: Request, env: Env, exec: ExecutionContext): Promise<Response> {
      const url = new URL(req.url);
      if (url.pathname.startsWith("/api/")) {
        return withApiHeaders(await handleApi(req, env, exec));
      }
      return env.ASSETS.fetch(req);
    },

    async email(message: ForwardableEmailMessage, env: Env, exec: ExecutionContext): Promise<void> {
      await handleEmail(message, env, exec, deps);
    },

    async scheduled(_controller: ScheduledController, env: Env): Promise<void> {
      await runCron(env, deps);
    },
  } satisfies ExportedHandler<Env>;
}

export default createApp({
  fetch: (input, init) => fetch(input, init),
  now: () => Date.now(),
});
