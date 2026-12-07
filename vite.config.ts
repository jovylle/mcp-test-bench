import { defineConfig } from "vitest/config";

// The page ships a strict CSP. The dev server injects inline scripts for hot reload,
// so the meta tag is removed while serving and kept in the production build.
export default defineConfig({
  plugins: [
    {
      name: "dev-no-csp",
      apply: "serve",
      transformIndexHtml: (html) =>
        html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, ""),
    },
  ],
  build: { target: "es2022" },
  test: { include: ["tests/**/*.test.ts"] },
});
