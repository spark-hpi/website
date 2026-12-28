import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["messages/**/*.test.ts", "monitor/**/*.test.ts"],
  },
});
