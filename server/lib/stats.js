const startedAt = Date.now();

let totalLookups = 0;
const countryCounts = new Map();
const ispCounts = new Map();
const recentLookups = [];
const MAX_RECENT = 50;

function recordLookup(geo) {
  totalLookups += 1;

  if (geo.country) {
    countryCounts.set(geo.country, (countryCounts.get(geo.country) || 0) + 1);
  }

  const ispKey = geo.isp || geo.org;
  if (ispKey) {
    ispCounts.set(ispKey, (ispCounts.get(ispKey) || 0) + 1);
  }

  recentLookups.unshift({ ip: geo.ip, country: geo.country, city: geo.city, at: Date.now() });
  if (recentLookups.length > MAX_RECENT) recentLookups.pop();
}

function topEntries(map, limit) {
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([name, count]) => ({ name, count }));
}

function snapshot() {
  return {
    uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
    totalLookups,
    topCountries: topEntries(countryCounts, 8),
    topIsps: topEntries(ispCounts, 8),
    recentLookups: recentLookups.slice(0, 10)
  };
}

module.exports = { recordLookup, snapshot };
