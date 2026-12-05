const express = require("express");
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

// Phase 1 security pack: explicit CSP (frontend uses Google Fonts + self-hosted
// assets only — no other external hosts), HSTS 1 year, SAMEORIGIN framing,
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
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      imgSrc: ["'self'", "data:"],
      connectSrc: ["'self'"],
      fontSrc: ["'self'", "data:", "https://fonts.gstatic.com"],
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
app.use(express.static(path.join(__dirname, "..", "public")));

app.use("/api", generalRateLimiter, routes);

app.use((req, res) => {
  res.status(404).json({ status: false, error: "Endpoint not found" });
});

app.use(errorHandler);

if (require.main === module) {
  app.listen(env.port, () => {
    logger.info(`ip-intel-api listening on ${env.port}`);
  });
}

module.exports = app;
