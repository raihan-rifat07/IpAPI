export interface Classification {
  valid: boolean;
  version: 4 | 6 | null;
  type: string | null;
  isPrivate: boolean;
}

export interface CountryMeta {
  name?: string;
  callingCode?: string;
  currency?: string;
  languages?: string[];
  flag?: string | null;
}

export interface Risk {
  score: number;
  level: "low" | "moderate" | "high";
  reasons: string[];
  note: string;
}

export interface LookupResult {
  status: true;
  ip: string;
  country: string | null;
  countryCode: string | null;
  region: string | null;
  regionCode: string | null;
  city: string | null;
  zip: string | null;
  lat: number | null;
  lon: number | null;
  timezone: string | null;
  isp: string | null;
  org: string | null;
  asn: string | null;
  asnName: string | null;
  mobile: boolean | null;
  proxy: boolean;
  hosting: boolean;
  reverseHost: string | null;
  provider: string;
  localTime: string | null;
  countryMeta: CountryMeta | null;
  distanceFromReferenceKm: number | null;
  risk: Risk;
  cached?: boolean;
  classification: Classification;
}

/** /api/lookup/self when the caller arrives via a private address. */
export interface SelfPrivateResult {
  status: true;
  ip: string;
  classification: Classification;
  message: string;
}

export type BatchEntry =
  | ({ ip: string; status: true } & Omit<LookupResult, "status" | "classification">)
  | { ip: string; status: false; error: string };

export interface BatchResult {
  status: true;
  count: number;
  results: BatchEntry[];
}

export interface CidrV4Result {
  status: true;
  input: string;
  version: 4;
  network: string;
  broadcast: string;
  netmask: string;
  wildcardMask: string;
  firstUsable: string;
  lastUsable: string;
  totalHosts: number;
  usableHosts: number;
  prefix: number;
}

export interface CidrV6Result {
  status: true;
  input: string;
  version: 6;
  network: string;
  prefix: number;
  totalAddresses: string;
  note: string;
}

export type CidrResult = CidrV4Result | CidrV6Result;

export interface StatsResult {
  status: true;
  uptimeSeconds: number;
  totalLookups: number;
  topCountries: { name: string; count: number }[];
  topIsps: { name: string; count: number }[];
  recentLookups: { ip: string; country: string | null; city: string | null; at: number }[];
  cache: { items: number; maxItems: number; ttlSeconds: number };
}

export interface HealthResult {
  status: true;
  uptime: number;
  cache: { items: number; maxItems: number; ttlSeconds: number };
  totalLookups: number;
}
