import { defineConfig } from "vite";
import tailwind from "@tailwindcss/vite";
export default defineConfig(({ mode }) => ({
  base: mode === "pages" ? "/Direction-App/" : "/",
  plugins: [tailwind()],
  build: { outDir: mode === "pages" ? "dist/pages" : "dist" },
}));
