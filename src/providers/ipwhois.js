const axios = require("axios");

const BASE_URL = "https://ipwho.is";

function normalize(data) {
  return {
    ip: data.ip,
    country: data.country || null,
    countryCode: data.country_code || null,
    region: data.region || null,
    regionCode: data.region_code || null,
    city: data.city || null,
    zip: data.postal || null,
    lat: data.latitude ?? null,
    lon: data.longitude ?? null,
    timezone: data.timezone?.id || null,
    isp: data.connection?.isp || null,
    org: data.connection?.org || null,
    asn: data.connection?.asn ? `AS${data.connection.asn}` : null,
    asnName: data.connection?.org || null,
    mobile: null,
    proxy: Boolean(data.security?.proxy) || Boolean(data.security?.vpn),
    hosting: Boolean(data.security?.hosting),
    reverseHost: null,
    provider: "ipwho.is"
  };
}

async function lookup(ip, timeoutMs) {
  const url = `${BASE_URL}/${encodeURIComponent(ip)}`;
  const res = await axios.get(url, { timeout: timeoutMs });

  if (!res.data || res.data.success === false) {
    const err = new Error(res.data?.message || "ipwho.is lookup failed");
    err.provider = "ipwho.is";
    throw err;
  }

  return normalize(res.data);
}

module.exports = { lookup };
