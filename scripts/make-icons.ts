// Renders apps/web/public/icons/icon.svg into the PNG icons with Playwright (SPEC §10.4).

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";

const dir = resolve(import.meta.dirname, "../apps/web/public/icons");
const svg = readFileSync(resolve(dir, "icon.svg"), "utf8");
const art = /<g id="art">[\s\S]*?<\/g>/.exec(svg)?.[0];
if (art === undefined) throw new Error('icon.svg needs a <g id="art"> group');

// Maskable icons need a full-bleed background with the art inside the 80 % safe zone.
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#1f4e46"/>
  <g transform="translate(51.2 51.2) scale(0.8)">${art}</g>
</svg>`;

// Android badges use only the alpha channel: a white sheet outline with a check.
const badge = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">
  <rect x="22" y="12" width="52" height="72" rx="7" fill="none" stroke="#fff" stroke-width="7"/>
  <path d="M33 49 l10 10 l20 -23" fill="none" stroke="#fff" stroke-width="8"
    stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

// The Apple touch icon is square; iOS rounds the corners itself.
const square = svg.replace(/ rx="112"/, "");

const outputs: Array<{ file: string; size: number; source: string }> = [
  { file: "icon-192.png", size: 192, source: svg },
  { file: "icon-512.png", size: 512, source: svg },
  { file: "icon-maskable-512.png", size: 512, source: maskable },
  { file: "apple-touch-icon.png", size: 180, source: square },
  { file: "badge-96.png", size: 96, source: badge },
];

const browser = await chromium.launch();
try {
  for (const { file, size, source } of outputs) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    const sized = source.replace("<svg ", `<svg width="${size}" height="${size}" `);
    await page.setContent(
      `<!doctype html><style>html,body{margin:0;background:transparent}</style>${sized}`,
    );
    await page.screenshot({ path: resolve(dir, file), omitBackground: true });
    await page.close();
    console.log(`icons/${file} (${size} px)`);
  }
} finally {
  await browser.close();
}
