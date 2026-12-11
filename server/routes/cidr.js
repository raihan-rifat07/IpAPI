const { Router } = require("express");
const { calculateCidr } = require("../services/cidr");

const router = Router();

router.get("/", (req, res) => {
  const input = String(req.query.input || "").trim();
  if (!input) {
    return res.status(400).json({ status: false, error: "input query param is required, e.g. 192.168.1.0/24" });
  }
  try {
    const result = calculateCidr(input);
    res.json({ status: true, ...result });
  } catch (err) {
    res.status(400).json({ status: false, error: err.message });
  }
});

module.exports = router;
