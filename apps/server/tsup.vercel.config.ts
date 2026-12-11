import { defineConfig } from "tsup";

export default defineConfig({
  entry: { index: "src/vercel.ts" },
  outDir: "../../api",
  format: ["esm"],
  platform: "node",
  target: "node20",
  clean: false,
  noExternal: [/^@tracker\//, "world-atlas", "topojson-client", "hono"],
  external: ["maxmind"],
  banner: { js: 'import { createRequire as __cr } from "node:module"; const require = __cr(import.meta.url);' },
});
