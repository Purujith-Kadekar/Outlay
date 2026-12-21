import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The API runs on :4000 (server/index.js). In dev, Vite proxies to it, so the
// browser only ever talks to http://localhost:5173.
export default defineConfig({
  root: "client",
  plugins: [react()],
  build: { outDir: "../dist", emptyOutDir: true },
  server: {
    port: 5173,
    proxy: {
      "/api": "http://127.0.0.1:4000",
      "/uploads": "http://127.0.0.1:4000",
    },
  },
});
