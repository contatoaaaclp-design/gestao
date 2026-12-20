import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { pwaBuild } from "./scripts/pwa-build";
export default defineConfig({
  plugins: [react(), pwaBuild()],
  server: {
    proxy: {
      "/api": "http://127.0.0.1:8787",
      "/forms": "http://127.0.0.1:8787",
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          firebase: ["firebase/app", "firebase/auth", "firebase/firestore"],
          documents: ["yjs"],
          validation: ["zod"],
        },
      },
    },
  },
});
