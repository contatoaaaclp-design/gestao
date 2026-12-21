// Export the supplied Farol artwork for browsers and installed PWAs.
// Run explicitly with: node scripts/generate-icons.mjs (Playwright Chromium required).
import { readFile, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  for (const [filename, size, logo] of [
    ["farol-logo.png", 192, true],
    ["icon-192.png", 192, false],
    ["icon-512.png", 512, false],
    ["apple-touch-icon.png", 180, false],
    ["icon-maskable-512.png", 512, false],
    ["favicon.png", 32, false],
  ]) {
    const source = logo ? "farol-original.jpg" : "pwa-artwork.png";
    const bytes = await readFile(new URL("../public/brand/" + source, import.meta.url));
    const mime = logo ? "image/jpeg" : "image/png";
    const data = await page.evaluate(async ({ url, size, logo, maskable }) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = logo ? 128 : size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      if (logo) {
        // Trim empty margins without changing the supplied artwork.
        ctx.drawImage(image, 510, 230, 1030, 1590, 0, 0, 128, size);
      } else {
        ctx.fillStyle = "#0346c8";
        ctx.fillRect(0, 0, size, size);
        const margin = maskable ? size * 0.1 : 0;
        ctx.drawImage(image, margin, margin, size - margin * 2, size - margin * 2);
      }
      return canvas.toDataURL("image/png").split(",")[1];
    }, { url: `data:${mime};base64,${bytes.toString("base64")}`, size, logo, maskable: filename.includes("maskable") });
    await writeFile(new URL("../public/icons/" + filename, import.meta.url), Buffer.from(data, "base64"));
  }
} finally {
  await browser.close();
}
