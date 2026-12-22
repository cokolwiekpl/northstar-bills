import preact from "@preact/preset-vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [preact()],
  build: { outDir: "dist" },
  // `npm run dev` serves the client with hot reload; the API comes from the running Worker.
  server: { proxy: { "/api": "http://127.0.0.1:8787" } },
});
