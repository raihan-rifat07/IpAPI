export type IPVersion = 4 | 6;

export type AddressKind =
  | "public"
  | "private"
  | "loopback"
  | "link-local"
  | "cgnat"
  | "multicast"
  | "documentation"
  | "benchmark"
  | "unspecified"
  | "reserved"
  | "broadcast"
  | "unique-local"
  | "ipv4-mapped"
  | "translation";

export type NetworkType = "isp" | "hosting" | "business" | "education" | "government" | "mobile" | "cdn" | "unknown";

export type RiskLevel = "low" | "moderate" | "elevated" | "high";

export type FeedCategory = "malware" | "attacker" | "spam" | "vpn" | "tor" | "datacenter" | "cloud";

export interface LocationInfo {
  continent?: string;
  continentCode?: string;
  country?: string;
  countryCode?: string;
  region?: string;
  city?: string;
  postalCode?: string;
  latitude?: number;
  longitude?: number;
  timezone?: string;
  utcOffsetMinutes?: number;
  localTime?: string;
  precision: "city" | "region" | "country" | "none";
}

export interface NetworkInfo {
  asn?: number;
  org?: string;
  isp?: string;
  domain?: string;
  route?: string;
  rir?: string;
  type?: NetworkType;
  hostname?: string;
  abuse?: { email?: string; phone?: string; name?: string };
}

export interface SecurityFlags {
  vpn: boolean | null;
  proxy: boolean | null;
  tor: boolean | null;
  hosting: boolean | null;
  abuser: boolean | null;
  crawler: boolean | null;
  mobile: boolean | null;
  provider?: string;
}

export interface FeedHit {
  id: string;
  name: string;
  category: FeedCategory;
}

export interface CloudInfo {
  provider: string;
  region?: string;
  service?: string;
}

export interface RiskReason {
  code: string;
  text: string;
  weight: number;
}

export interface SecurityInfo extends SecurityFlags {
  score: number;
  level: RiskLevel;
  reasons: RiskReason[];
  feeds: FeedHit[];
  cloud?: CloudInfo;
  abuseConfidence?: number;
  abuseReports?: number;
}

export interface ExposureInfo {
  ports: number[];
  hostnames: string[];
  tags: string[];
  vulns: string[];
  cpes: string[];
}

export interface CountryInfo {
  code: string;
  name: string;
  native?: string;
  capital?: string;
  continent?: string;
  currency?: { code: string; name: string; symbol: string };
  languages: { code: string; name: string }[];
  callingCodes: string[];
  flagEmoji: string;
}

export interface AstroInfo {
  sunrise?: string;
  sunset?: string;
  dayLengthMinutes?: number;
  isDaylight?: boolean;
  moonPhase: string;
  moonIllumination: number;
}

export interface ProviderReport {
  id: string;
  name: string;
  ok: boolean;
  ms: number;
  error?: string;
  location?: Partial<LocationInfo>;
  network?: Partial<NetworkInfo>;
  flags?: Partial<SecurityFlags>;
}

export interface ConsensusField {
  value: string;
  agree: number;
  total: number;
}

export interface Consensus {
  country?: ConsensusField;
  city?: ConsensusField;
  asn?: ConsensusField;
  centroid?: { latitude: number; longitude: number };
  spreadKm: number;
  agreement: number;
}

export interface IntelExtras {
  hostname?: string;
  route?: string;
  rir?: string;
  allocated?: string;
  exposure?: ExposureInfo;
  abuseConfidence?: number;
  abuseReports?: number;
  virustotal?: { malicious: number; suspicious: number; harmless: number; undetected: number; reputation?: number };
}

export interface LookupResult {
  query: string;
  ip: string;
  version: IPVersion;
  kind: AddressKind;
  resolved?: { host: string; addresses: string[] };
  location: LocationInfo;
  network: NetworkInfo;
  security: SecurityInfo;
  exposure?: ExposureInfo;
  country?: CountryInfo;
  astro?: AstroInfo;
  providers: ProviderReport[];
  sources: string[];
  cached: boolean;
  elapsedMs: number;
  generatedAt: string;
  notes: string[];
}

export interface CompareResult {
  ip: string;
  reports: ProviderReport[];
  consensus: Consensus;
  distancesKm: Record<string, Record<string, number>>;
  elapsedMs: number;
}

export interface DnsRecord {
  type: string;
  name: string;
  value: string;
  ttl?: number;
  priority?: number;
}

export interface DnsResult {
  host: string;
  records: DnsRecord[];
  errors: Record<string, string>;
  resolver: string;
  elapsedMs: number;
}

export interface WhoisEntity {
  roles: string[];
  name?: string;
  email?: string;
  phone?: string;
  address?: string;
  handle?: string;
}

export interface WhoisResult {
  kind: "ip" | "domain" | "asn";
  query: string;
  handle?: string;
  name?: string;
  type?: string;
  country?: string;
  range?: { start: string; end: string };
  cidrs: string[];
  status: string[];
  events: { action: string; date: string }[];
  entities: WhoisEntity[];
  nameservers: string[];
  registrar?: string;
  dnssec?: boolean;
  remarks: string[];
  source: string;
}

export interface AsnResult {
  asn: number;
  holder?: string;
  announced?: boolean;
  block?: { resource?: string; name?: string; description?: string };
  prefixes: { v4: string[]; v6: string[] };
  prefixCount: number;
  upstreams: { asn: number; power: number }[];
  downstreams: { asn: number; power: number }[];
  neighbourCounts?: { left: number; right: number; unique: number };
  rpki?: { prefix: string; status: string };
}

export interface BlocklistEntry {
  zone: string;
  listed: boolean;
  response?: string;
  error?: string;
  ms: number;
}

export interface BlocklistResult {
  target: string;
  ip?: string;
  kind: "ip" | "domain";
  listed: number;
  checked: number;
  failed: number;
  entries: BlocklistEntry[];
  feeds: FeedHit[];
  elapsedMs: number;
}

export interface CidrResult {
  input: string;
  version: IPVersion;
  address: string;
  network: string;
  prefix: number;
  mask?: string;
  wildcard?: string;
  broadcast?: string;
  firstHost: string;
  lastHost: string;
  totalAddresses: string;
  usableHosts: string;
  class?: string;
  kind: AddressKind;
  binary: { address: string; mask: string; network: string };
  firstAddress: string;
  lastAddress: string;
}

export interface ConvertResult {
  input: string;
  version: IPVersion;
  compressed: string;
  expanded: string;
  decimal: string;
  hex: string;
  binary: string;
  octal?: string;
  ipv4Mapped?: string;
  ptr: string;
  kind: AddressKind;
}

export interface PortResult {
  port: number;
  state: "open" | "closed" | "filtered";
  service?: string;
  ms?: number;
}

export interface PortsResult {
  target: string;
  ip: string;
  ports: PortResult[];
  elapsedMs: number;
}

export interface PingResult {
  target: string;
  ip: string;
  port: number;
  sent: number;
  received: number;
  lossPct: number;
  minMs?: number;
  avgMs?: number;
  maxMs?: number;
  jitterMs?: number;
  samples: (number | null)[];
}

export interface TraceHop {
  ttl: number;
  ip?: string;
  host?: string;
  rtts: (number | null)[];
  avgMs?: number;
  location?: Partial<LocationInfo>;
  asn?: number;
  org?: string;
  kind?: AddressKind;
}

export interface EmailHop {
  index: number;
  from?: string;
  by?: string;
  protocol?: string;
  ip?: string;
  timestamp?: string;
  delaySec?: number;
  location?: Partial<LocationInfo>;
  asn?: number;
  org?: string;
}

export interface EmailFinding {
  level: "info" | "warn" | "bad";
  text: string;
}

export interface EmailAnalysis {
  headers: Record<string, string>;
  auth: { spf?: string; dkim?: string; dmarc?: string };
  hops: EmailHop[];
  originIp?: string;
  findings: EmailFinding[];
  verdict: "clean" | "suspicious" | "malicious" | "unknown";
}

export interface ProviderStatus {
  id: string;
  name: string;
  kind: "local" | "remote";
  enabled: boolean;
  keyed: boolean;
  configured: boolean;
  free: string;
  calls: number;
  failures: number;
  avgMs: number;
  lastError?: string;
}

export interface FeedStatus {
  id: string;
  name: string;
  category: FeedCategory;
  url: string;
  entries: number;
  updatedAt?: string;
  state: "idle" | "loading" | "ready" | "error" | "disabled";
  error?: string;
}

export interface StatsSnapshot {
  startedAt: string;
  uptimeSec: number;
  lookups: number;
  cacheHits: number;
  cacheSize: number;
  topCountries: { code: string; count: number }[];
  topNetworks: { asn: number; org?: string; count: number }[];
  providers: ProviderStatus[];
  database: { city?: string; asn?: string; builtAt?: string };
}

export interface LookupStep {
  id: string;
  label: string;
  status: "start" | "ok" | "skip" | "fail";
  ms?: number;
  detail?: string;
}

export interface LookupOptions {
  lang?: string;
  providers?: string[];
  strategy?: "local" | "fallback" | "merge";
  intel?: boolean;
  fresh?: boolean;
  onStep?: (step: LookupStep) => void;
  signal?: AbortSignal;
}

export interface ApiEndpoint {
  method: "GET" | "POST";
  path: string;
  summary: string;
  params?: { name: string; in: "path" | "query" | "body"; description: string; required?: boolean; example?: string }[];
  example: string;
  stream?: boolean;
}
