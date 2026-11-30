import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const assetVersion = process.env.VITE_ASSET_VERSION ?? Date.now().toString(36);

export default defineConfig({
  // GitHub Pages project sites live under /<repo>/; local/dev and most hosts use /.
  base: process.env.GITHUB_PAGES === "true" ? "/verde-residence/" : "/",
  define: {
    "import.meta.env.VITE_ASSET_VERSION": JSON.stringify(assetVersion),
  },
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: 5173,
  },
  preview: {
    host: "127.0.0.1",
    port: 4173,
  },
  build: {
    target: "es2022",
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
