import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { fileURLToPath } from "node:url";

const clientDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  root: clientDir,
  // Relative asset URLs so the GitHub Pages demo works at /scholarscout/.
  base: "./",
  build: {
    outDir: path.join(clientDir, "dist"),
    emptyOutDir: true,
  },
  server: {
    port: 5179,
    proxy: {
      "/api": "http://127.0.0.1:7109",
    },
  },
});
