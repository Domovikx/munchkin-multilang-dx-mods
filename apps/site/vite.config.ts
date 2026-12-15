import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import stylex from "@stylexjs/unplugin";

/**
 * GitHub Pages project site. `VITE_BASE` (or `BASE_URL`) overrides the base
 * for a custom domain or a local preview; components never hardcode paths —
 * every asset goes through `import.meta.env.BASE_URL`.
 */
export const PROJECT_BASE = "/munchkin-multilang-dx-mods/";

export default defineConfig(({ command, isPreview }) => {
  const base =
    process.env.VITE_BASE ??
    process.env.BASE_URL ??
    (isPreview || command === "build" ? PROJECT_BASE : "/");

  return {
    base,
    plugins: [stylex.vite(), react()],
    build: {
      target: "es2022",
      outDir: "dist",
      sourcemap: false,
      // Keep flags/fonts as real files with the configured base instead of
      // inlining them into the JS bundle (GitHub Pages checks asset paths).
      assetsInlineLimit: 0,
    },
    server: {
      host: "127.0.0.1",
      port: 5173,
      strictPort: true,
    },
    preview: {
      host: "127.0.0.1",
      port: 4173,
      strictPort: true,
    },
  };
});
