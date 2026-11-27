// Builds the Live Shield content script as one self-contained file (content scripts can't load modules).
import { defineConfig } from "vite";
import { resolve } from "node:path";

export default defineConfig({
  publicDir: false,
  build: {
    outDir: resolve(import.meta.dirname, "dist"),
    emptyOutDir: false,
    lib: { entry: resolve(import.meta.dirname, "content/live-shield.js"), formats: ["iife"], name: "ClarityLiveShield", fileName: () => "content.js" },
  },
});
