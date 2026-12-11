const dns = require("dns").promises;
const { countryMeta } = require("../data/countries");

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function reverseDns(ip) {
  try {
    const hosts = await dns.reverse(ip);
    return hosts[0] || null;
  } catch {
    return null;
  }
}

function localTimeAt(timezone) {
  if (!timezone) return null;
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      dateStyle: "full",
      timeStyle: "long"
    }).format(new Date());
  } catch {
    return null;
  }
}

function riskScore(geo) {
  let score = 0;
  const reasons = [];

  if (geo.proxy) {
    score += 40;
    reasons.push("proxy or VPN detected");
  }
  if (geo.hosting) {
    score += 30;
    reasons.push("datacenter or hosting IP");
  }
  if (geo.mobile) {
    reasons.push("mobile carrier network");
  }
  if (!geo.isp && !geo.org) {
    score += 10;
    reasons.push("no ISP or organization data available");
  }

  const level = score >= 60 ? "high" : score >= 30 ? "moderate" : "low";
  return { score: Math.min(score, 100), level, reasons, note: "heuristic based on available signals, not a definitive verdict" };
}

async function enrich(geo, options = {}) {
  const reverseHost = geo.reverseHost || (await reverseDns(geo.ip));

  return {
    reverseHost,
    localTime: localTimeAt(geo.timezone),
    countryMeta: countryMeta(geo.countryCode),
    distanceFromReferenceKm:
      options.refLat != null && options.refLon != null && geo.lat != null && geo.lon != null
        ? Math.round(haversineKm(options.refLat, options.refLon, geo.lat, geo.lon))
        : null,
    risk: riskScore(geo)
  };
}

module.exports = { enrich, haversineKm, reverseDns, localTimeAt, riskScore };
