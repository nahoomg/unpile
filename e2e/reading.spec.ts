import type { Page } from "@playwright/test";
import { expect, offOrigin, test } from "./fixtures.ts";

const LETTERS = "fixtures/letters";

type Files = Parameters<import("@playwright/test").FileChooser["setFiles"]>[0];

/** Records every progress text the app shows. */
async function recordProgress(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { __progress: string[] }).__progress = seen;
    new MutationObserver(() => {
      const el = document.querySelector("[data-testid=progress-text]");
      const text = el?.textContent ?? "";
      if (text !== "" && seen.at(-1) !== text) seen.push(text);
    }).observe(document, { subtree: true, childList: true, characterData: true });
  });
}

async function progressSeen(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as { __progress: string[] }).__progress);
}

async function choose(page: Page, files: Files): Promise<void> {
  await page.getByRole("button", { name: "Add a letter" }).click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("dialog").getByRole("button", { name: "Choose a file" }).click();
  await (await chooser).setFiles(files);
}

async function letterText(page: Page): Promise<string> {
  await page.getByTestId("item-card").first().click();
  await page.getByText("Letter text").first().click();
  return (await page.getByTestId("letter-text").allInnerTexts()).join("\n");
}

async function storedDocs(page: Page): Promise<Array<{ text: string; pages: number }>> {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open("unpile");
        open.onerror = () => {
          reject(new Error("open failed"));
        };
        open.onsuccess = () => {
          const req = open.result.transaction("documents").objectStore("documents").getAll();
          req.onsuccess = () => {
            resolve(
              (req.result as Array<{ text: string; pages: unknown[] }>).map((d) => ({
                text: d.text,
                pages: d.pages.length,
              })),
            );
            open.result.close();
          };
        };
      }),
  );
}

function expectFullProgress(seen: string[], total: number): void {
  const reading = seen.filter((t) => t.startsWith("Reading page"));
  expect(reading[0]).toMatch(new RegExp(`^Reading page 1 of ${total}… 0%$`));
  expect(reading.at(-1)).toMatch(new RegExp(`^Reading page ${total} of ${total}… 100%$`));
}

test("AC2.1 reads a PDF's text layer with pdf.js, without OCR", async ({ page, watch }) => {
  await recordProgress(page);
  await page.goto("/");
  await choose(page, `${LETTERS}/brightwater-bill.pdf`);
  await expect(page.getByTestId("item-card")).toHaveCount(1);
  const text = await letterText(page);
  expect(text).toContain("Brightwater Utilities Ltd");
  expect(text).toContain("IE29 AIBK 9311 5212 3456 78");
  expect(watch.requests.filter((url) => url.includes("/ocr/"))).toEqual([]);
  expectFullProgress(await progressSeen(page), 1);
  expect(offOrigin(watch)).toEqual([]);
});

test("AC2.2 reads a photo with the self-hosted OCR", async ({ page, watch }) => {
  await recordProgress(page);
  await page.goto("/");
  await choose(page, `${LETTERS}/brightwater-bill.png`);
  await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
  await expect(page.getByTestId("item-card")).toHaveCount(1, { timeout: 90_000 });
  const text = await letterText(page);
  expect(text).toContain("Brightwater");
  expect(text).toContain("84.20");
  expectFullProgress(await progressSeen(page), 1);
  expect(watch.requests.some((url) => url.includes("/ocr/lang/"))).toBe(true);
  expect(offOrigin(watch)).toEqual([]);
});

test("AC2.3 joins two photos into one letter with a page break", async ({ page }) => {
  await page.goto("/");
  await choose(page, `${LETTERS}/brightwater-bill.png`);
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("1 page ready")).toBeVisible();
  const chooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: "Add another page" }).click();
  await (await chooser).setFiles(`${LETTERS}/brightwater-bill.png`);
  await expect(dialog.getByText("2 pages ready")).toBeVisible();
  await dialog.getByRole("button", { name: "Done" }).click();
  const card = page.getByTestId("item-card");
  await expect(card).toHaveCount(1, { timeout: 120_000 });
  await card.click();
  await expect(page.getByRole("img", { name: /^Page \d of 2$/ })).toHaveCount(2);
  const [doc] = await storedDocs(page);
  expect(doc?.pages).toBe(2);
  expect(doc?.text.split("\n\f\n")).toHaveLength(2);
});

test("AC2.4 shows its own error for each bad input and creates nothing", async ({
  page,
  context,
}) => {
  await page.goto("/");
  const maker = await context.newPage();
  await maker.setContent(
    `<!doctype html>${Array.from({ length: 11 }, (_, i) => `<p style="break-after:page">Page ${i + 1}</p>`).join("")}`,
  );
  const elevenPages = await maker.pdf();
  await maker.close();

  const cases: Array<{ files: Files; done?: boolean; message: string }> = [
    {
      files: { name: "big.png", mimeType: "image/png", buffer: Buffer.alloc(21 * 1024 * 1024, 1) },
      message: "This file is too large. The limit is 20 MB.",
    },
    {
      files: { name: "eleven.pdf", mimeType: "application/pdf", buffer: elevenPages },
      message: "This letter has too many pages. The limit is 10.",
    },
    {
      files: {
        name: "letter.docx",
        mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        buffer: Buffer.from("PK\u0003\u0004 not really a docx"),
      },
      message: "Unpile can't read this kind of file. Use a photo, PNG, JPEG or PDF.",
    },
    {
      files: { name: "broken.png", mimeType: "image/png", buffer: Buffer.from("not an image") },
      done: true,
      message: "Unpile couldn't open this image.",
    },
  ];
  for (const { files, done, message } of cases) {
    await choose(page, files);
    if (done === true) await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
    const alert = page.getByRole("alert").filter({ hasText: message });
    await expect(alert).toBeVisible();
    await alert.getByRole("button", { name: "Discard" }).click();
    await expect(alert).toHaveCount(0);
  }
  await expect(page.getByTestId("item-card")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Nothing to do" })).toBeVisible();
  expect(await storedDocs(page)).toEqual([]);
});

test("AC2.5 renders and OCRs a PDF without a text layer", async ({ page, watch }) => {
  await page.goto("/");
  await choose(page, `${LETTERS}/brightwater-bill-scanned.pdf`);
  await expect(page.getByTestId("item-card")).toHaveCount(1, { timeout: 90_000 });
  const text = await letterText(page);
  expect(text).toContain("Brightwater");
  expect(text).toContain("84.20");
  expect(watch.requests.some((url) => url.includes("/ocr/worker.min.js"))).toBe(true);
  expect(offOrigin(watch)).toEqual([]);
});

test("AC7.1 /ocr/* carries the security headers", async ({ request }) => {
  for (const path of ["/ocr/worker.min.js", "/ocr/lang/eng.traineddata.gz"]) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(200);
    expect(res.headers()["content-security-policy"]).toContain("default-src 'self'");
    expect(res.headers()["x-content-type-options"]).toBe("nosniff");
    expect(res.headers()["referrer-policy"]).toBe("no-referrer");
  }
});
