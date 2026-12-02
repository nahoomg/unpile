// Shared Playwright fixtures (SPEC §12.4): a fixed clock, a collector that fails the test on any
// console error, CSP violation or page error, and a recorder of every request URL.

import { execFile } from "node:child_process";
import { createECDH, type ECDH } from "node:crypto";
import { promisify } from "node:util";
import {
  test as base,
  expect,
  type APIRequestContext,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { decrypt } from "http_ece";

export const CLOCK = new Date("2026-12-20T09:00:00Z");
export const ORIGIN = "http://127.0.0.1:8787";

export interface Watch {
  errors: string[];
  requests: string[];
  /** Resource URLs whose HTTP error responses the test provokes on purpose. */
  expectedHttpErrors: RegExp[];
}

/** Records requests and problems for a context and its pages. Use it for extra contexts too. */
export async function watchContext(context: BrowserContext): Promise<Watch> {
  const watch: Watch = { errors: [], requests: [], expectedHttpErrors: [] };
  context.on("request", (req) => {
    watch.requests.push(req.url());
  });
  await context.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      console.error(`CSP violation: ${event.violatedDirective} blocked ${event.blockedURI}`);
    });
  });
  const attach = (page: Page): void => {
    page.on("console", (msg) => {
      if (msg.type() !== "error") return;
      const url = msg.location().url;
      const expected =
        msg.text().startsWith("Failed to load resource: the server responded with a status of") &&
        watch.expectedHttpErrors.some((re) => re.test(url));
      if (!expected) watch.errors.push(`console: ${msg.text()} (${url})`);
    });
    page.on("pageerror", (err) => {
      watch.errors.push(`pageerror: ${err.message}`);
    });
  };
  context.pages().forEach(attach);
  context.on("page", attach);
  return watch;
}

/** Installs the fixed clock in a page before it loads anything. */
export async function installClock(page: Page): Promise<void> {
  await page.clock.install({ time: CLOCK });
}

export function apiRequests(watch: Watch): string[] {
  return watch.requests.filter((url) => url.startsWith(`${ORIGIN}/api/`));
}

export function offOrigin(watch: Watch): string[] {
  return watch.requests.filter(
    (url) => !url.startsWith(`${ORIGIN}/`) && !url.startsWith("data:") && !url.startsWith("blob:"),
  );
}

export const STUB_ENDPOINT = "https://fcm.googleapis.com/fcm/send/e2e-stub";

export interface PushStub {
  endpoint: string;
  /** The subscription's private key, to decrypt payloads in tests. */
  ecdh: ECDH;
  auth: Buffer;
  /** Decrypts an RFC 8291 payload from its hex form. */
  open: (payloadHex: string) => unknown;
}

/**
 * Replaces PushManager.subscribe and getSubscription (SPEC §12.4). The stub's subscription has
 * a real P-256 key, so payloads the app encrypts can be decrypted here.
 */
export async function stubPush(context: BrowserContext): Promise<PushStub> {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  const auth = Buffer.from(crypto.getRandomValues(new Uint8Array(16)));
  await context.grantPermissions(["notifications"]);
  await context.addInitScript(
    ({ endpoint, p256dh, authBytes }) => {
      const key = (bytes: number[]): ArrayBuffer => new Uint8Array(bytes).buffer;
      const subscription = {
        endpoint,
        expirationTime: null,
        options: { userVisibleOnly: true, applicationServerKey: null },
        getKey: (name: string) =>
          name === "p256dh" ? key(p256dh) : name === "auth" ? key(authBytes) : null,
        toJSON: () => ({ endpoint }),
        unsubscribe: () => {
          localStorage.removeItem("e2e-push");
          return Promise.resolve(true);
        },
      };
      const proto = PushManager.prototype as unknown as Record<string, unknown>;
      proto.subscribe = () => {
        localStorage.setItem("e2e-push", "1");
        return Promise.resolve(subscription);
      };
      proto.getSubscription = () =>
        Promise.resolve(localStorage.getItem("e2e-push") === "1" ? subscription : null);
    },
    { endpoint: STUB_ENDPOINT, p256dh: [...ecdh.getPublicKey()], authBytes: [...auth] },
  );
  return {
    endpoint: STUB_ENDPOINT,
    ecdh,
    auth,
    open: (payloadHex) =>
      JSON.parse(
        decrypt(Buffer.from(payloadHex, "hex"), {
          version: "aes128gcm",
          privateKey: ecdh,
          authSecret: auth,
        }).toString("utf8"),
      ) as unknown,
  };
}

export interface TestReminderRow {
  deviceId: string;
  id: string;
  sendAt: number;
  payloadHex: string;
}

/** Reads every stored reminder through the test-only route. */
export async function testReminders(request: APIRequestContext): Promise<TestReminderRow[]> {
  const res = await request.get("/api/__test/reminders");
  expect(res.status()).toBe(200);
  return ((await res.json()) as { rows: TestReminderRow[] }).rows;
}

/** Runs scripts/send-mail.ts against the local Worker. */
export async function sendMail(
  file: string,
  to: string,
): Promise<{ code: number; output: string }> {
  try {
    const { stdout } = await promisify(execFile)("node", [
      "scripts/send-mail.ts",
      file,
      "--to",
      to,
    ]);
    return { code: 0, output: stdout.trim() };
  } catch (err) {
    const e = err as { code?: number; stdout?: string };
    return { code: e.code ?? 1, output: (e.stdout ?? "").trim() };
  }
}

export function hexOf(text: string): string {
  return Buffer.from(text, "utf8").toString("hex");
}

export const test = base.extend<{ watch: Watch }>({
  watch: [
    async ({ context }, use) => {
      const watch = await watchContext(context);
      await use(watch);
      expect(watch.errors, "console errors, CSP violations or page errors").toEqual([]);
    },
    { auto: true },
  ],
  page: async ({ page }, use) => {
    await installClock(page);
    await use(page);
  },
});

export { expect };
