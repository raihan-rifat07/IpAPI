const { Router } = require("express");
const { classifyIp } = require("../services/validate");
const { lookupIp } = require("../services/lookupService");
const env = require("../config/env");

const router = Router();

router.get("/", async (req, res, next) => {
  try {
    const raw = String(req.query.ips || "")
      .split(",")
      .map(s => s.trim())
      .filter(Boolean);

    if (raw.length === 0) {
      return res.status(400).json({ status: false, error: "ips query param is required, comma-separated" });
    }
    if (raw.length > env.maxBatchSize) {
      return res.status(400).json({ status: false, error: `Max ${env.maxBatchSize} IPs per batch request` });
    }

    const results = await Promise.all(
      raw.map(async ip => {
        const classification = classifyIp(ip);
        if (!classification.valid) {
          return { ip, status: false, error: "invalid IP address" };
        }
        if (classification.isPrivate) {
          return { ip, status: false, error: `${classification.type} address` };
        }
        try {
          const data = await lookupIp(ip);
          return { ip, status: true, ...data };
        } catch (err) {
          return { ip, status: false, error: err.message };
        }
      })
    );

    res.json({ status: true, count: results.length, results });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
