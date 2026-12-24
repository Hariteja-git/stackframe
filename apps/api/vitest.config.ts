import swc from "unplugin-swc";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    root: "./",
    include: ["src/**/*.test.ts", "test/**/*.test.ts"],
    // Integration tests share one database; run files sequentially.
    fileParallelism: false,
    globalSetup: ["./test/global-setup.ts"],
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
  plugins: [
    // Nest relies on emitDecoratorMetadata, which esbuild does not support.
    swc.vite({ module: { type: "es6" } }),
  ],
});
