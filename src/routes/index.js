const { Router } = require("express");
const lookupRoutes = require("./lookup");
const batchRoutes = require("./batch");
const cidrRoutes = require("./cidr");
const statsRoutes = require("./stats");
const streamRoutes = require("./stream");
const healthRoutes = require("./health");
const { heavy: heavyRateLimiter } = require("../middleware/rateLimiter");

const router = Router();

router.use("/lookup", lookupRoutes);
// Heavy endpoints (batch = up to 20 upstream lookups per request,
// stream = SSE + upstream lookups): 30 req/min/IP on top of the general limit.
router.use("/batch", heavyRateLimiter, batchRoutes);
router.use("/cidr", cidrRoutes);
router.use("/stats", statsRoutes);
router.use("/stream", heavyRateLimiter, streamRoutes);
router.use("/health", healthRoutes);

router.get("/", (req, res) => {
  res.json({
    status: true,
    endpoints: {
      lookup: "/api/lookup/<ip>",
      self: "/api/lookup/self",
      batch: "/api/batch?ips=8.8.8.8,1.1.1.1",
      cidr: "/api/cidr?input=192.168.1.0/24",
      stream: "/api/stream/<ip>",
      stats: "/api/stats",
      health: "/api/health"
    }
  });
});

module.exports = router;
