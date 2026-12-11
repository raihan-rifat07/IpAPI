import { defineConfig } from "tsup";

export default defineConfig({
  entry: { index: "src/index.tsx" },
  format: ["esm"],
  platform: "node",
  target: "node20",
  clean: true,
  noExternal: [/^@tracker\//, "world-atlas", "topojson-client"],
  banner: { js: '#!/usr/bin/env node\nimport { createRequire as __cr } from "node:module"; const require = __cr(import.meta.url);' },
});
