const axios = require("axios");

const BASE_URL = "http://ip-api.com/json";
const FIELDS = [
  "status",
  "message",
  "country",
  "countryCode",
  "region",
  "regionName",
  "city",
  "zip",
  "lat",
  "lon",
  "timezone",
  "isp",
  "org",
  "as",
  "asname",
  "mobile",
  "proxy",
  "hosting",
  "query",
  "reverse"
].join(",");

function normalize(data) {
  return {
    ip: data.query,
    country: data.country || null,
    countryCode: data.countryCode || null,
    region: data.regionName || null,
    regionCode: data.region || null,
    city: data.city || null,
    zip: data.zip || null,
    lat: data.lat ?? null,
    lon: data.lon ?? null,
    timezone: data.timezone || null,
    isp: data.isp || null,
    org: data.org || null,
    asn: data.as || null,
    asnName: data.asname || null,
    mobile: Boolean(data.mobile),
    proxy: Boolean(data.proxy),
    hosting: Boolean(data.hosting),
    reverseHost: data.reverse || null,
    provider: "ip-api.com"
  };
}

async function lookup(ip, timeoutMs) {
  const url = `${BASE_URL}/${encodeURIComponent(ip)}?fields=${FIELDS}`;
  const res = await axios.get(url, { timeout: timeoutMs });

  if (!res.data || res.data.status !== "success") {
    const err = new Error(res.data?.message || "ip-api.com lookup failed");
    err.provider = "ip-api.com";
    throw err;
  }

  return normalize(res.data);
}

module.exports = { lookup };
