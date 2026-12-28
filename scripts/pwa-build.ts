import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { type Plugin } from "vite";
/** Version installation caches together with the application, without caching its data. */
export function pwaBuild(): Plugin {
  let outputDirectory = "";
  return {
    name: "gestao-pwa-build",
    apply: "build",
    configResolved(config) {
      outputDirectory = resolve(config.root, config.build.outDir);
    },
    async writeBundle(_options, bundle) {
      const files = [
        "offline.html",
        "offline-boards.js",
        "manifest.webmanifest",
        "icons/farol-logo.png",
        "icons/icon-192.png",
        "icons/notification-badge-96.png",
        "icons/icon-512.png",
        "icons/icon-maskable-512.png",
        "icons/apple-touch-icon.png",
      ];
      const source = await readFile(resolve(outputDirectory, "sw.js"), "utf8");
      const hash = createHash("sha256").update(source);
      for (const filename of files)
        hash.update(await readFile(resolve(outputDirectory, filename)));
      for (const filename of Object.keys(bundle).sort()) {
        const entry = bundle[filename];
        hash.update(filename);
        hash.update(entry.type === "chunk" ? entry.code : entry.source);
      }
      const version = hash.digest("hex").slice(0, 20);
      if (!source.includes("__GESTAO_PWA_BUILD__"))
        throw Error("O service worker precisa de um identificador de build.");
      await writeFile(
        resolve(outputDirectory, "sw.js"),
        source.replace("__GESTAO_PWA_BUILD__", version),
        "utf8",
      );
    },
  };
}
