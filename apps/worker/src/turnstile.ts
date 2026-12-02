// Turnstile siteverify (SPEC §9.5). Outside production, an empty secret accepts `dev-skip`.

import { turnstileDevSkip } from "./env.ts";
import type { Ctx } from "./router.ts";

export const DEV_SKIP_TOKEN = "dev-skip";
const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export async function verifyTurnstile(c: Ctx, token: string): Promise<boolean> {
  if (turnstileDevSkip(c.cfg)) return token === DEV_SKIP_TOKEN;
  if (token === DEV_SKIP_TOKEN || c.cfg.turnstileSecret === "") return false;
  const form = new FormData();
  form.set("secret", c.cfg.turnstileSecret);
  form.set("response", token);
  const ip = c.req.headers.get("CF-Connecting-IP");
  if (ip !== null) form.set("remoteip", ip);
  let res: Response;
  try {
    res = await c.deps.fetch(SITEVERIFY, { method: "POST", body: form });
  } catch {
    return false;
  }
  if (!res.ok) return false;
  const data: unknown = await res.json().catch(() => null);
  if (typeof data !== "object" || data === null) return false;
  const { success, hostname } = data as { success?: unknown; hostname?: unknown };
  return success === true && hostname === c.url.hostname;
}
