const { Router } = require("express");
const { classifyIp } = require("../services/validate");
const { lookupIp } = require("../services/lookupService");

const router = Router();

router.get("/self", async (req, res, next) => {
  try {
    const ip = String(req.ip || "").replace("::ffff:", "");
    const classification = classifyIp(ip);

    if (!classification.valid || classification.isPrivate) {
      return res.json({
        status: true,
        ip,
        classification,
        message:
          "The connection reached this server through a private or internal address at this hop. " +
          "This is common in some hosting setups. Try /api/lookup/<ip> with a known public IP instead."
      });
    }

    const data = await lookupIp(ip);
    res.json({ status: true, ...data, classification });
  } catch (err) {
    next(err);
  }
});

router.get("/:ip", async (req, res, next) => {
  try {
    const { ip } = req.params;
    const classification = classifyIp(ip);

    if (!classification.valid) {
      return res.status(400).json({ status: false, error: `"${ip}" is not a valid IP address` });
    }

    if (classification.isPrivate) {
      return res.status(400).json({
        status: false,
        error: `${ip} is a ${classification.type} address — public lookups only work on globally routable IPs`,
        classification
      });
    }

    const refLat = req.query.refLat ? parseFloat(req.query.refLat) : null;
    const refLon = req.query.refLon ? parseFloat(req.query.refLon) : null;

    const data = await lookupIp(ip, { refLat, refLon });
    res.json({ status: true, ...data, classification });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
