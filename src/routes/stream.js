const { Router } = require("express");
const { classifyIp } = require("../services/validate");
const ipapi = require("../providers/ipapi");
const ipwhois = require("../providers/ipwhois");
const { enrich } = require("../services/enrichment");
const cache = require("../lib/cache");
const stats = require("../lib/stats");
const logger = require("../lib/logger");
const env = require("../config/env");

const router = Router();

router.get("/:ip", async (req, res) => {
  const { ip } = req.params;

  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive"
  });
  res.flushHeaders();

  const send = (event, data) => {
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  const classification = classifyIp(ip);
  if (!classification.valid) {
    send("error", { message: `"${ip}" is not a valid IP address` });
    return res.end();
  }
  if (classification.isPrivate) {
    send("error", { message: `${ip} is a ${classification.type} address, not publicly routable` });
    return res.end();
  }

  send("step", { message: `target acquired: ${ip}` });

  try {
    const cacheKey = `geo:${ip}`;
    let geo = cache.get(cacheKey);

    if (geo) {
      send("step", { message: "cache hit — skipping upstream query" });
    } else {
      send("step", { message: "querying primary geolocation provider (ip-api.com)" });
      try {
        geo = await ipapi.lookup(ip, env.providerTimeoutMs);
        send("step", { message: `resolved via ${geo.provider}` });
      } catch (primaryErr) {
        logger.warn({ ip, err: primaryErr.message }, "primary provider failed during stream, falling back");
        send("step", { message: "primary provider failed — falling back to ipwho.is" });
        try {
          geo = await ipwhois.lookup(ip, env.providerTimeoutMs);
          send("step", { message: `resolved via ${geo.provider}` });
        } catch (fallbackErr) {
          throw new Error(`All geolocation providers failed: ${fallbackErr.message}`);
        }
      }
      cache.set(cacheKey, geo);
    }

    send("step", { message: "running reverse DNS lookup" });
    send("step", { message: "cross-referencing country metadata" });
    const enrichment = await enrich(geo, {});
    send("step", { message: "computing risk signals" });

    stats.recordLookup(geo);

    send("result", { ...geo, ...enrichment, classification });
    send("done", { ok: true });
  } catch (err) {
    send("error", { message: err.message });
  } finally {
    res.end();
  }
});

module.exports = router;
