import type { LookupResult } from "@tracker/core";

export const TEXT_FIELDS: Record<string, (result: LookupResult) => string | undefined> = {
  ip: (r) => r.ip,
  country: (r) => r.location.countryCode,
  country_name: (r) => r.location.country,
  city: (r) => r.location.city,
  region: (r) => r.location.region,
  asn: (r) => (r.network.asn ? `AS${r.network.asn}` : undefined),
  org: (r) => r.network.org,
  tz: (r) => r.location.timezone,
  loc: (r) =>
    typeof r.location.latitude === "number" && typeof r.location.longitude === "number" ? `${r.location.latitude},${r.location.longitude}` : undefined,
  hostname: (r) => r.network.hostname,
};
