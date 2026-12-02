// Copies the self-hosted OCR engine and language data into apps/web/public/ocr/ (SPEC §6.4).
// The folder is gitignored; `pnpm dev` and `pnpm build` run this first.

import { copyFileSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const web = resolve(import.meta.dirname, "../apps/web");
const modules = join(web, "node_modules");
const out = join(web, "public/ocr");

function copy(from: string, to: string): boolean {
  const source = statSync(from);
  try {
    const target = statSync(to);
    if (target.size === source.size && target.mtimeMs >= source.mtimeMs) return false;
  } catch {
    // Missing; copy it.
  }
  copyFileSync(from, to);
  return true;
}

mkdirSync(join(out, "core"), { recursive: true });
mkdirSync(join(out, "lang"), { recursive: true });

const copies: Array<[string, string]> = [
  [join(modules, "tesseract.js/dist/worker.min.js"), join(out, "worker.min.js")],
];

const core = join(modules, "tesseract.js-core");
for (const name of readdirSync(core)) {
  if (/^tesseract-core.*\.wasm(\.js)?$/.test(name)) {
    copies.push([join(core, name), join(out, "core", name)]);
  }
}

for (const lang of ["eng", "deu"]) {
  const file = `${lang}.traineddata.gz`;
  copies.push([
    join(modules, `@tesseract.js-data/${lang}/4.0.0_best_int/${file}`),
    join(out, "lang", file),
  ]);
}

let changed = 0;
for (const [from, to] of copies) if (copy(from, to)) changed++;
console.log(`OCR assets: ${copies.length} files in apps/web/public/ocr (${changed} updated)`);
