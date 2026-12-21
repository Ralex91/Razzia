import { defineConfig } from "rolldown"

export default defineConfig({
  input: "src/index.ts",
  platform: "node",
  transform: {
    define: {
      "process.env.NODE_ENV": '"production"',
    },
  },
  output: {
    file: "dist/index.cjs",
    // Inline dynamic imports (from the Anthropic SDK) into the single file.
    codeSplitting: false,
    format: "cjs",
    minify: true,
    sourcemap: true,
  },
})
