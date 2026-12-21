import { defineConfig } from "@playwright/test";
import base from "./playwright.config";
export default defineConfig({
  ...base,
  testDir: "./a11y-tests",
  outputDir: "accessibility-test-results",
  timeout: 60000,
});
