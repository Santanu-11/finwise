import path from "path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { include: ["tests/unit/**/*.test.ts"] },
  resolve: { alias: { "@": path.resolve(import.meta.dirname) } },
});
