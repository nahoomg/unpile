// Starts the local Worker (SPEC §12.5). `--e2e` uses a fresh state folder, the fixture model,
// ENVIRONMENT=test, fresh VAPID keys and the Turnstile dev skip, so a real key is never used.

import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { webcrypto } from "node:crypto";

const e2e = process.argv.includes("--e2e");
const worker = resolve(import.meta.dirname, "../apps/worker");
const dist = resolve(import.meta.dirname, "../apps/web/dist");
const wrangler = join(worker, "node_modules/.bin/wrangler");

if (!existsSync(join(dist, "index.html"))) {
  mkdirSync(dist, { recursive: true });
  writeFileSync(join(dist, "index.html"), "<!doctype html><title>Unpile</title>\n");
}

const envFiles = [join(worker, "dev.defaults.env")];
const vars: string[] = [];
let state: string;

if (e2e) {
  state = join(worker, ".wrangler/e2e");
  rmSync(state, { recursive: true, force: true });
  mkdirSync(state, { recursive: true });
  const pair = await webcrypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
    "sign",
    "verify",
  ]);
  const pub = Buffer.from(await webcrypto.subtle.exportKey("raw", pair.publicKey)).toString(
    "base64url",
  );
  const jwk = JSON.stringify(await webcrypto.subtle.exportKey("jwk", pair.privateKey));
  const file = join(state, "e2e.env");
  writeFileSync(
    file,
    [
      "ENVIRONMENT=test",
      `VAPID_PUBLIC_KEY=${pub}`,
      `VAPID_PRIVATE_JWK='${jwk}'`,
      "TURNSTILE_SITE_KEY=",
      "TURNSTILE_SECRET=",
      "",
    ].join("\n"),
  );
  envFiles.push(file);
  vars.push("--var", "ENVIRONMENT:test", "--var", "MODEL_PROVIDER:fixture");
} else {
  state = join(worker, ".wrangler/state");
  const devVars = join(worker, ".dev.vars");
  if (existsSync(devVars)) envFiles.push(devVars);
}

const envArgs = envFiles.flatMap((f) => ["--env-file", f]);

const migrate = spawnSync(
  wrangler,
  ["d1", "migrations", "apply", "unpile", "--local", "--persist-to", state],
  { cwd: worker, stdio: "inherit", env: { ...process.env, CI: "1" } },
);
if (migrate.status !== 0) process.exit(migrate.status ?? 1);

const child = spawn(
  wrangler,
  [
    "dev",
    "--ip",
    "127.0.0.1",
    "--port",
    "8787",
    "--persist-to",
    state,
    "--test-scheduled",
    ...envArgs,
    ...vars,
  ],
  { cwd: worker, stdio: "inherit" },
);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    child.kill(signal);
  });
}
child.on("exit", (code) => {
  process.exit(code ?? 0);
});
