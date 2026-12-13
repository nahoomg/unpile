// Shared Playwright fixtures (SPEC §12.4): a fixed clock, a collector that fails the test on any
// console error, CSP violation or page error, and a recorder of every request URL.

import { test as base, expect, type BrowserContext, type Page } from "@playwright/test";

export const CLOCK = new Date("2026-12-20T09:00:00Z");
export const ORIGIN = "http://127.0.0.1:8787";

export interface Watch {
  errors: string[];
  requests: string[];
}

/** Records requests and problems for a context and its pages. Use it for extra contexts too. */
export async function watchContext(context: BrowserContext): Promise<Watch> {
  const watch: Watch = { errors: [], requests: [] };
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
      if (msg.type() === "error") watch.errors.push(`console: ${msg.text()}`);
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
