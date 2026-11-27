// Builds the Chrome extension side panel from the same source as the web app.
import { defineConfig } from "vite";
import { resolve } from "node:path";

export default defineConfig({
  root: resolve(import.meta.dirname),
  envDir: resolve(import.meta.dirname, ".."),
  publicDir: resolve(import.meta.dirname, "public"),
  base: "./",
  build: {
    outDir: resolve(import.meta.dirname, "dist"),
    emptyOutDir: true,
    rollupOptions: { input: { sidepanel: resolve(import.meta.dirname, "sidepanel.html"), offscreen: resolve(import.meta.dirname, "offscreen.html") } },
  },
});
