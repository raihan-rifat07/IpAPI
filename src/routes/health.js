const { Router } = require("express");
const cache = require("../lib/cache");
const stats = require("../lib/stats");

const router = Router();

router.get("/", (req, res) => {
  res.json({
    status: true,
    uptime: process.uptime(),
    cache: cache.stats(),
    totalLookups: stats.snapshot().totalLookups
  });
});

module.exports = router;
