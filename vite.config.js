import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const rootDir = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  root: rootDir,
  server: {
    port: 8080,
    strictPort: true,
    open: "/",
  },
  preview: {
    port: 8080,
    strictPort: true,
  },
  build: {
    rollupOptions: {
      input: {
        main: resolve(rootDir, "index.html"),
        minimal: resolve(rootDir, "minimal.html"),
        constructionSafetyTraining: resolve(rootDir, "construction-safety-training.html"),
        constructionSite: resolve(rootDir, "construction-site.html"),
        construction: resolve(rootDir, "construction.html"),
        constructionShell: resolve(rootDir, "construction-shell.html"),
        constructionDevelopedLite: resolve(rootDir, "construction-developed-lite.html"),
        oshaLite: resolve(rootDir, "osha-lite.html"),
      },
    },
  },
});
