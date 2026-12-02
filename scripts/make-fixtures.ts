// Renders the fictional letters with Playwright's Chromium (SPEC §15.1): a PDF with a text layer
// and a .txt for each, the bill as a PNG and as a scanned PDF, the two .eml files, and the
// sample's saved reading.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";

const root = resolve(import.meta.dirname, "..");
const letters = join(root, "fixtures/letters");
const mail = join(root, "fixtures/mail");
const sampleDir = join(root, "apps/web/public/sample");
const readingDir = join(root, "apps/web/src/sample");
const written: string[] = [];

function write(path: string, data: string | Buffer): void {
  writeFileSync(path, data);
  written.push(path.slice(root.length + 1));
}

// A4 at 150 dpi.
const PNG_WIDTH = 1240;
const A4_CSS = { width: 794, height: 1123 };

const browser = await chromium.launch();
try {
  const names = readdirSync(letters)
    .filter((f) => f.endsWith(".html"))
    .map((f) => f.slice(0, -5))
    .sort();
  for (const name of names) {
    const page = await browser.newPage({
      viewport: A4_CSS,
      deviceScaleFactor: PNG_WIDTH / A4_CSS.width,
    });
    await page.goto(pathToFileURL(join(letters, `${name}.html`)).href);
    const text = await page.evaluate(() => document.body.innerText.trim());
    write(join(letters, `${name}.txt`), `${text}\n`);
    if (name === "brightwater-bill") {
      const png = await page.screenshot({ type: "png" });
      write(join(letters, `${name}.png`), png);
      mkdirSync(sampleDir, { recursive: true });
      write(join(sampleDir, `${name}.png`), png);
    }
    await page.emulateMedia({ media: "print" });
    write(join(letters, `${name}.pdf`), await page.pdf({ preferCSSPageSize: true }));
    await page.close();
  }

  // A page holding only the bill's image, so the PDF has no text layer.
  const png = readFileSync(join(letters, "brightwater-bill.png")).toString("base64");
  const scan = await browser.newPage();
  await scan.setContent(
    `<!doctype html><style>@page{size:A4;margin:0}html,body{margin:0}img{display:block;width:210mm;height:297mm}</style><img alt="" src="data:image/png;base64,${png}">`,
  );
  write(join(letters, "brightwater-bill-scanned.pdf"), await scan.pdf({ preferCSSPageSize: true }));
  await scan.close();
} finally {
  await browser.close();
}

// Mail fixtures, with fixed dates and message IDs.
function wrap(base64: string): string {
  return (base64.match(/.{1,76}/g) ?? []).join("\r\n");
}

mkdirSync(mail, { recursive: true });
const invoicePdf = readFileSync(join(letters, "lakeside-invoice.pdf")).toString("base64");
write(
  join(mail, "lakeside-invoice.eml"),
  [
    "From: Lakeside Internet <billing@lakeside.example>",
    "To: Alex Murphy <alex@example.invalid>",
    "Subject: Ihre Rechnung RE-2026-1207",
    "Date: Mon, 07 Dec 2026 08:15:00 +0100",
    "Message-ID: <re-2026-1207@lakeside.example>",
    "MIME-Version: 1.0",
    'Content-Type: multipart/mixed; boundary="lakeside-boundary"',
    "",
    "--lakeside-boundary",
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: 8bit",
    "",
    "Ihre Rechnung finden Sie im Anhang.",
    "",
    "--lakeside-boundary",
    'Content-Type: application/pdf; name="RE-2026-1207.pdf"',
    'Content-Disposition: attachment; filename="RE-2026-1207.pdf"',
    "Content-Transfer-Encoding: base64",
    "",
    wrap(invoicePdf),
    "--lakeside-boundary--",
    "",
  ].join("\r\n"),
);
write(
  join(mail, "html-only.eml"),
  [
    "From: Harbor Dental <reminders@harbor-dental.example>",
    "To: Alex Murphy <alex@example.invalid>",
    "Subject: Appointment reminder",
    "Date: Tue, 15 Dec 2026 10:00:00 +0000",
    "Message-ID: <checkup-2027-01-12@harbor-dental.example>",
    "MIME-Version: 1.0",
    "Content-Type: text/html; charset=utf-8",
    "Content-Transfer-Encoding: 8bit",
    "",
    '<p>Dear Alex,</p><p>This is a reminder of your dental check-up on <b>12 January 2027</b> at 10:30.</p><p>Harbor Dental</p><img src="https://tracker.invalid/pixel.gif" alt="">',
    "",
  ].join("\r\n"),
);

// The sample's saved reading is the bill fixture's model result.
const model = join(root, "fixtures/model/brightwater-bill.json");
if (existsSync(model)) {
  mkdirSync(readingDir, { recursive: true });
  const { result } = JSON.parse(readFileSync(model, "utf8")) as { result: unknown };
  write(join(readingDir, "brightwater-bill.reading.json"), `${JSON.stringify(result, null, 2)}\n`);
}

for (const file of written) console.log(file);
