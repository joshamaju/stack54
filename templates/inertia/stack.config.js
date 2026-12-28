// @ts-check

import hono from "@hono/vite-dev-server";
import { defineConfig } from "stack54/config";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  build: { minify: false },
  views: ["src/views/**/*.svelte"],
  vite: {
    plugins: [hono({ entry: "src/entry.ts" }), tailwindcss()],
  },
});
