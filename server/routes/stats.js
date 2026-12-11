const { Router } = require("express");
const stats = require("../lib/stats");
const cache = require("../lib/cache");

const router = Router();

router.get("/", (req, res) => {
  res.json({ status: true, ...stats.snapshot(), cache: cache.stats() });
});

module.exports = router;
