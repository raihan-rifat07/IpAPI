require("dotenv").config();

function toInt(value, fallback) {
  const parsed = parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseOrigins(value) {
  if (!value) return ["http://localhost:3000", "http://127.0.0.1:3000"];
  const list = value.split(",").map(s => s.trim()).filter(Boolean);
  if (list.length === 1 && list[0] === "*") return "*";
  return list;
}

module.exports = {
  port: toInt(process.env.PORT, 3000),
  env: process.env.NODE_ENV || "development",
  trustProxyHops: toInt(process.env.TRUST_PROXY_HOPS, 1),
  providerTimeoutMs: toInt(process.env.PROVIDER_TIMEOUT_MS, 8000),
  cacheTtlSeconds: toInt(process.env.CACHE_TTL_SECONDS, 300),
  cacheMaxItems: toInt(process.env.CACHE_MAX_ITEMS, 500),
  rateLimitWindowMs: toInt(process.env.RATE_LIMIT_WINDOW_MS, 60000),
  rateLimitMax: toInt(process.env.RATE_LIMIT_MAX, 120),
  rateLimitHeavyMax: toInt(process.env.RATE_LIMIT_HEAVY_MAX, 30),
  maxBatchSize: toInt(process.env.MAX_BATCH_SIZE, 20),
  // Comma-separated allowlist. Default is localhost only — add the live
  // origin via ALLOWED_ORIGINS at deploy time. No more allow-all default.
  allowedOrigins: parseOrigins(process.env.ALLOWED_ORIGINS)
};
