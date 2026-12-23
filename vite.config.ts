import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { pwaBuild } from "./scripts/pwa-build";
export default defineConfig({
  plugins: [react(), pwaBuild(), {
    // Match Workers Static Assets' clean HTML URLs in local dev and preview.
    name: "public-privacy-url",
    configureServer(server) {
      server.middlewares.use((request, _response, next) => {
        request.url = request.url?.replace(/^\/privacidade\/?(?=\?|$)/, "/privacidade.html");
        next();
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((request, _response, next) => {
        request.url = request.url?.replace(/^\/privacidade\/?(?=\?|$)/, "/privacidade.html");
        next();
      });
    },
  }],
  server: {
    proxy: {
      "/api": "http://127.0.0.1:8787",
      "/forms": "http://127.0.0.1:8787",
    },
  },
  build: {
    target: ["chrome107", "edge107", "firefox104", "safari16"],
    rolldownOptions: {
      output: {
        manualChunks(id) {
          const path = id.replaceAll("\\", "/");
          if (
            path.includes("/node_modules/@firebase/") ||
            path.includes("/node_modules/firebase/")
          )
            return "firebase";
          if (path.includes("/node_modules/yjs/")) return "documents";
          if (path.includes("/node_modules/zod/")) return "validation";
        },
      },
    },
  },
});
