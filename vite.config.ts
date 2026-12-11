import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The Express API runs on PORT (default 3000). In dev, Vite serves the UI
// on 5173 and proxies API calls to it; in production Express serves dist/.
const apiTarget = `http://127.0.0.1:${process.env.PORT || 3000}`;

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": apiTarget,
    },
  },
});
