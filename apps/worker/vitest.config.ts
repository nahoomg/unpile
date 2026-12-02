import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineProject } from "vitest/config";

// The wrangler config points assets at ../web/dist, which must exist.
const dist = new URL("../web/dist/", import.meta.url);
if (!existsSync(new URL("index.html", dist))) {
  mkdirSync(dist, { recursive: true });
  writeFileSync(new URL("index.html", dist), "<!doctype html><title>Unpile</title>\n");
}

// Resolve from this file, because the root config runs Vitest from the repo root.
const migrations = await readD1Migrations(fileURLToPath(new URL("migrations", import.meta.url)));
const vapid = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
  "sign",
  "verify",
]);
const vapidPublic = Buffer.from(await crypto.subtle.exportKey("raw", vapid.publicKey)).toString(
  "base64url",
);
const vapidPrivate = JSON.stringify(await crypto.subtle.exportKey("jwk", vapid.privateKey));

export default defineProject({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc" },
      miniflare: {
        bindings: {
          ENVIRONMENT: "test",
          MODEL_PROVIDER: "fixture",
          INTAKE_DOMAIN: "in.unpile.test",
          VAPID_PUBLIC_KEY: vapidPublic,
          VAPID_PRIVATE_JWK: vapidPrivate,
          VAPID_SUBJECT: "mailto:dev@example.invalid",
          TURNSTILE_SITE_KEY: "",
          TURNSTILE_SECRET: "",
          GEMINI_API_KEY: "",
          TEST_MIGRATIONS: migrations,
        },
      },
    }),
  ],
  test: { name: "worker", include: ["test/**/*.test.ts"], setupFiles: ["./test/setup.ts"] },
});
