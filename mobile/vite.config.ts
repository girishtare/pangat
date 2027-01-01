import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import app from "./app.config.json" with { type: "json" };

// The sums come from the website's own files (src/lib), so the two can't differ.
export default defineConfig({
  plugins: [react(), { name: "app-config", transformIndexHtml: (html) => html.replaceAll("%NAME%", app.name).replaceAll("%WEB%", new URL(app.web).origin).replaceAll("%FILES%", app.files) }],
  resolve: { alias: { "@lib": fileURLToPath(new URL("../src/lib", import.meta.url)) } },
  build: { target: "chrome95", outDir: "dist" },
});
