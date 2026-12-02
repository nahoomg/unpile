// Delivers an .eml file to the local Worker's email() handler (SPEC §4.5):
//   node scripts/send-mail.ts <file.eml> --to <address> [--from <address>] [--url http://127.0.0.1:8787]
// Prints `accepted`, or `rejected: <reason>` and exits 1.

import { readFileSync } from "node:fs";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? undefined : process.argv[i + 1];
}

const file = process.argv
  .slice(2)
  .find((a, i, all) => !a.startsWith("--") && !all[i - 1]?.startsWith("--"));
const to = arg("to");
if (file === undefined || to === undefined) {
  console.error(
    "Usage: node scripts/send-mail.ts <file.eml> --to <address> [--from <address>] [--url <worker url>]",
  );
  process.exit(2);
}
const raw = readFileSync(file);
const header = /^From:.*<([^>]+)>/im.exec(raw.toString("utf8"))?.[1];
const from = arg("from") ?? header ?? "sender@example.invalid";
const base = arg("url") ?? "http://127.0.0.1:8787";

// wrangler 4.169's local endpoint; older releases used /cdn-cgi/handler/email.
const url = new URL("/cdn-cgi/local/email", base);
url.searchParams.set("from", from);
url.searchParams.set("to", to);

const res = await fetch(url, { method: "POST", body: raw });
const text = await res.text();
if (res.ok) {
  console.log("accepted");
  process.exit(0);
}
const reason = /rejected email with the following reason: (.*)$/s.exec(text)?.[1]?.trim();
console.log(`rejected: ${reason ?? `HTTP ${res.status} ${text.trim()}`}`);
process.exit(1);
