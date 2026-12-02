// Small page helpers shared by the specs.

import type { FileChooser, Page } from "@playwright/test";

export type Files = Parameters<FileChooser["setFiles"]>[0];

export const LETTERS = "fixtures/letters";

export async function choose(page: Page, files: Files): Promise<void> {
  await page.getByRole("button", { name: "Add a letter" }).click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("dialog").getByRole("button", { name: "Choose a file" }).click();
  await (await chooser).setFiles(files);
}

export async function home(page: Page): Promise<void> {
  await page.getByRole("link", { name: "Unpile", exact: true }).click();
}

export const cards = (page: Page) => page.getByTestId("item-card");

/** Reads the device ID from the app's IndexedDB. */
export async function deviceId(page: Page): Promise<string> {
  return page.evaluate(
    () =>
      new Promise<string>((resolve, reject) => {
        const open = indexedDB.open("unpile");
        open.onerror = () => {
          reject(new Error("open failed"));
        };
        open.onsuccess = () => {
          const req = open.result.transaction("identity").objectStore("identity").get("self");
          req.onsuccess = () => {
            resolve((req.result as { deviceId: string }).deviceId);
            open.result.close();
          };
        };
      }),
  );
}

export function itemIdFromUrl(page: Page): string {
  const id = /#\/item\/([\w-]+)$/.exec(page.url())?.[1];
  if (id === undefined) throw new Error(`Not on an item page: ${page.url()}`);
  return id;
}
