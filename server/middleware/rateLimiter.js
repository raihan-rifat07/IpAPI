const rateLimit = require("express-rate-limit");
const env = require("../config/env");

function makeLimiter(max, options = {}) {
  return rateLimit({
    windowMs: env.rateLimitWindowMs,
    max,
    standardHeaders: true, // RateLimit-* headers + Retry-After on 429
    legacyHeaders: false,
    message: { status: false, error: "Too many requests, slow down" },
    ...options
  });
}

// General API limit: 120 req/min/IP (Phase 1 security pack).
// Health is excluded from rate limiting.
const general = makeLimiter(env.rateLimitMax, {
  skip: (req) => req.path === "/health" || req.path === "/health/"
});

// Heavy/costly endpoints (batch = up to 20 upstream lookups, stream = SSE +
// upstream lookups): 30 req/min/IP.
const heavy = makeLimiter(env.rateLimitHeavyMax);

module.exports = { general, heavy };
