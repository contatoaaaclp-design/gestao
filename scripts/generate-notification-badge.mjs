// Render the vector badge only. Existing colour/installation artwork is untouched.
import { readFile, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
const svg = await readFile(new URL("../public/icons/notification-badge.svg", import.meta.url), "utf8");
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 96, height: 96 }, deviceScaleFactor: 1 });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`);
  const png = await page.screenshot({ omitBackground: true });
  await writeFile(new URL("../public/icons/notification-badge-96.png", import.meta.url), png);
} finally { await browser.close(); }
