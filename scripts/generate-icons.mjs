// Raster exports of our existing vector identity; no external images or fonts.
// Run explicitly with: node scripts/generate-icons.mjs (Playwright Chromium required).
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
const source = await readFile(
  new URL("../public/icons/gestao.svg", import.meta.url),
  "utf8",
);
const browser = await chromium.launch();
try {
  for (const [filename, size, maskable] of [
    ["icon-192.png", 192, false],
    ["icon-512.png", 512, false],
    ["apple-touch-icon.png", 180, true],
    ["icon-maskable-512.png", 512, true],
  ]) {
    const page = await browser.newPage({
      viewport: { width: size, height: size },
      deviceScaleFactor: 1,
    });
    const svg = (
      maskable ? source.replace('rx="112"', 'rx="0"') : source
    ).replace('width="512" height="512"', `width="${size}" height="${size}"`);
    await page.setContent(
      `<style>html,body{margin:0;background:transparent}svg{display:block}</style>${svg}`,
    );
    await page.screenshot({
      path: fileURLToPath(
        new URL("../public/icons/" + filename, import.meta.url),
      ),
      omitBackground: true,
    });
    await page.close();
  }
} finally {
  await browser.close();
}
