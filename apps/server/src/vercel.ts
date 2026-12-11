import { configFromEnv, createEngine } from "@tracker/core";
import { createApp } from "./app";
import { parseTrust } from "./clientip";

const env = process.env;
const engine = createEngine(configFromEnv(env, { dataDir: env.TRACKER_DATA_DIR ?? "/tmp/tracker", feeds: "off" }));
const rate = Number(env.TRACKER_RATE_LIMIT);

export default createApp(engine, {
  trustProxy: parseTrust(env.TRACKER_TRUST_PROXY, "any"),
  rateLimit: env.TRACKER_RATE_LIMIT !== undefined && Number.isFinite(rate) ? rate : undefined,
  corsOrigin: env.TRACKER_CORS_ORIGIN,
});
