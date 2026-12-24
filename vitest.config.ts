import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const src = (p: string) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({
  resolve: { alias: { "@": src("./src"), "server-only": src("./tests/server-only.ts") } },
  test: { include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"], globalSetup: "./tests/setup-db.ts", fileParallelism: false, testTimeout: 30000, hookTimeout: 60000 },
});
