import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Relative base so the same build works at a domain root, under the
// GitHub Pages project path (/ascended-cards-club/), or from any static
// subpath. The app uses in-memory screen state (no URL routing), so
// no SPA fallback rewrites are needed.
export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
  build: {
    outDir: "dist",
    assetsInlineLimit: 4096,
  },
});
