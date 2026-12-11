const ipapi = require("../providers/ipapi");
const ipwhois = require("../providers/ipwhois");
const { enrich } = require("./enrichment");
const cache = require("../lib/cache");
const stats = require("../lib/stats");
const logger = require("../lib/logger");
const env = require("../config/env");

async function resolveGeo(ip) {
  try {
    return await ipapi.lookup(ip, env.providerTimeoutMs);
  } catch (err) {
    logger.warn({ ip, err: err.message }, "primary provider failed, falling back to ipwho.is");
    try {
      return await ipwhois.lookup(ip, env.providerTimeoutMs);
    } catch (fallbackErr) {
      const wrapped = new Error(`All geolocation providers failed: ${fallbackErr.message}`);
      wrapped.status = 502;
      throw wrapped;
    }
  }
}

async function lookupIp(ip, options = {}) {
  const cacheKey = `geo:${ip}`;
  let geo = cache.get(cacheKey);
  const cached = Boolean(geo);

  if (!geo) {
    geo = await resolveGeo(ip);
    cache.set(cacheKey, geo);
  }

  const enrichment = await enrich(geo, options);
  stats.recordLookup(geo);

  return { ...geo, ...enrichment, cached };
}

module.exports = { lookupIp };
