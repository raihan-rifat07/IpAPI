import type { LookupResult } from "./types";

export interface Change {
  field: string;
  from: string;
  to: string;
}

const show = (value: unknown): string => (value === undefined || value === null || value === "" ? "-" : String(value));

export function diffLookup(prev: LookupResult, next: LookupResult): Change[] {
  const pairs: [string, unknown, unknown][] = [
    ["ip", prev.ip, next.ip],
    ["country", prev.location.countryCode, next.location.countryCode],
    ["region", prev.location.region, next.location.region],
    ["city", prev.location.city, next.location.city],
    ["asn", prev.network.asn, next.network.asn],
    ["organisation", prev.network.org, next.network.org],
    ["hostname", prev.network.hostname, next.network.hostname],
    ["risk", prev.security.level, next.security.level],
    ["vpn", prev.security.vpn, next.security.vpn],
    ["proxy", prev.security.proxy, next.security.proxy],
    ["tor", prev.security.tor, next.security.tor],
    ["hosting", prev.security.hosting, next.security.hosting],
  ];
  return pairs.filter(([, a, b]) => show(a) !== show(b)).map(([field, a, b]) => ({ field, from: show(a), to: show(b) }));
}
