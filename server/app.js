const express = require("express");
const fs = require("fs");
const path = require("path");
const cors = require("cors");
const helmet = require("helmet");
const pinoHttp = require("pino-http");

const env = require("./config/env");
const logger = require("./lib/logger");
const routes = require("./routes");
const { general: generalRateLimiter } = require("./middleware/rateLimiter");
const errorHandler = require("./middleware/errorHandler");

const app = express();

app.set("trust proxy", env.trustProxyHops);

// Phase 1 security pack: explicit CSP (frontend is self-hosted only —
// no external hosts), HSTS 1 year, SAMEORIGIN framing,
// no-referrer (stricter than the spec baseline; kept from helmet default),
// camera/mic/geolocation disabled (app uses none of them).
// upgrade-insecure-requests is deliberately NOT set: it would break local
// HTTP dev by upgrading same-origin fetch() calls to https.
app.use(helmet({
  crossOriginResourcePolicy: false,
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", "data:"],
      connectSrc: ["'self'"],
      fontSrc: ["'self'", "data:"],
      frameAncestors: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"]
    }
  },
  frameguard: { action: "sameorigin" },
  hsts: { maxAge: 31536000, includeSubDomains: true },
  referrerPolicy: { policy: "no-referrer" },
  permissionsPolicy: {
    features: {
      camera: [],
      microphone: [],
      geolocation: []
    }
  }
}));
// helmet drops empty-array permissions-policy features, so set the header
// explicitly: camera/mic/geolocation disabled (the app uses none of them).
app.use((req, res, next) => {
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  next();
});
app.use(cors({ origin: env.allowedOrigins }));
app.use(pinoHttp({ logger }));

app.use("/api", generalRateLimiter, routes);

// Frontend: the Vite build in dist/ when present, plus public/ for the
// logo, robots.txt and llms.txt. Unknown non-API GETs fall back to the
// SPA entry so client-side routes resolve; API 404s stay JSON.
const distDir = path.join(__dirname, "..", "dist");
const distIndex = path.join(distDir, "index.html");
app.use(express.static(distDir));
app.use(express.static(path.join(__dirname, "..", "public")));
app.use((req, res) => {
  if (req.method === "GET" && !req.path.startsWith("/api")) {
    if (fs.existsSync(distIndex)) return res.sendFile(distIndex);
    return res
      .status(503)
      .json({ status: false, error: "Frontend not built. Run `npm run build` first." });
  }
  res.status(404).json({ status: false, error: "Endpoint not found" });
});

app.use(errorHandler);

if (require.main === module) {
  app.listen(env.port, () => {
    logger.info(`ip-intel-api listening on ${env.port}`);
  });
}

module.exports = app;
