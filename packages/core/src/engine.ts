import { astroInfo, zoneInfo } from "./astro";
import { defaultDataDir } from "./config";
import { detectPublicIp } from "./self";
import { TTLCache } from "./cache";
import { continentOf, countryInfo, regionName } from "./countries";
import { DEFAULT_DNS_TYPES, lookupDns, makeResolver, resolveHost, reverseLookup, type DnsType } from "./dns";
import { describeError, withTimeout } from "./http";
import { classifyNetwork } from "./intel/classify";
import { checkDnsbl, DOMAIN_ZONES, IPV6_ZONES, IP_ZONES } from "./intel/dnsbl";
import { FeedStore, type FeedMode } from "./intel/feeds";
import { assessRisk } from "./intel/risk";
import { abuseIpDb, cymruOrigin, internetDb, virusTotal } from "./intel/sources";
import { LocalDatabase, type LocalMeta } from "./local";
import { geoMedian, haversineKm } from "./net/geo";
import {
  classifyIP,
  extractHostname,
  formatIP,
  isValidHostname,
  parseIP,
  reverseLabels,
  stripPort,
  unmapIPv4,
  type ParsedIP,
} from "./net/ip";
import { findProvider, REMOTE_PROVIDERS, type Keys, type RemoteProvider } from "./providers";
import { analyzeEmail } from "./tools/email";
import { resolveProbeTarget, scanPorts, tcpPing } from "./tools/probe";
import { rdap } from "./tools/rdap";
import { asnLookup } from "./tools/ripe";
import { traceRoute, type TraceOptions } from "./tools/trace";
import type {
  AddressKind,
  AsnResult,
  BlocklistResult,
  CompareResult,
  Consensus,
  ConsensusField,
  DnsResult,
  EmailAnalysis,
  FeedStatus,
  IntelExtras,
  LocationInfo,
  LookupOptions,
  LookupResult,
  NetworkInfo,
  PingResult,
  PortsResult,
  ProviderReport,
  ProviderStatus,
  SecurityFlags,
  SecurityInfo,
  StatsSnapshot,
  TraceHop,
  WhoisResult,
} from "./types";

export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InputError";
  }
}

export interface EngineConfig {
  dataDir?: string;
  keys?: Keys;
  cacheTtlMs?: number;
  cacheSize?: number;
  feeds?: FeedMode;
  feedIds?: string[];
  feedRefreshHours?: number;
  dnsServers?: string[];
  dnsTimeoutMs?: number;
  providers?: string[];
  providerTimeoutMs?: number;
  intelTimeoutMs?: number;
  allowPrivateProbes?: boolean;
  dnsblZones?: string[];
}

export type BatchItem = { query: string; result: LookupResult } | { query: string; error: string };

export interface Engine {
  readonly ready: Promise<void>;
  lookup(target: string, options?: LookupOptions): Promise<LookupResult>;
  me(clientIp: string | undefined, options?: LookupOptions): Promise<LookupResult>;
  intel(ip: string): Promise<IntelExtras>;
  compare(target: string, options?: { lang?: string; providers?: string[] }): Promise<CompareResult>;
  batch(
    targets: string[],
    options?: LookupOptions & { concurrency?: number },
    onItem?: (index: number, item: BatchItem) => void,
  ): Promise<BatchItem[]>;
  dns(host: string, types?: string[]): Promise<DnsResult>;
  reverse(ip: string): Promise<string[]>;
  whois(target: string): Promise<WhoisResult>;
  asn(input: string | number): Promise<AsnResult>;
  blocklist(target: string): Promise<BlocklistResult>;
  ports(target: string, ports: number[]): Promise<PortsResult>;
  ping(target: string, options?: { port?: number; count?: number }): Promise<PingResult>;
  trace(target: string, options?: TraceOptions): AsyncGenerator<TraceHop>;
  email(raw: string): Promise<EmailAnalysis>;
  providers(): ProviderStatus[];
  feeds(): FeedStatus[];
  stats(): StatsSnapshot;
  refreshFeeds(): Promise<void>;
  close(): void;
}

const KIND_NOTES: Record<AddressKind, string> = {
  public: "",
  private: "Private network address (RFC 1918). It is not routable on the public Internet.",
  loopback: "Loopback address. It always refers to the local machine.",
  "link-local": "Link-local address. It is only valid on the local network segment.",
  cgnat: "Carrier-grade NAT shared address space (RFC 6598). It is not routable on the public Internet.",
  multicast: "Multicast address. It identifies a group of hosts, not a single machine.",
  documentation: "Reserved for documentation and examples. It never appears on the real Internet.",
  benchmark: "Reserved for network benchmarking tests.",
  unspecified: "Unspecified address. It means no address.",
  reserved: "Reserved address range. It is not assigned for public use.",
  broadcast: "Limited broadcast address.",
  "unique-local": "Unique local address (RFC 4193). It is not routable on the public Internet.",
  "ipv4-mapped": "IPv4-mapped IPv6 address.",
  translation: "NAT64 translation prefix.",
};

function normalizeLang(lang?: string): string {
  const base = (lang ?? "en").toLowerCase().split(/[-_]/)[0];
  return /^[a-z]{2,3}$/.test(base) ? base : "en";
}

const precisionRank = (l: Partial<LocationInfo>) => (l.city ? 3 : l.region ? 2 : l.countryCode || l.country ? 1 : 0);

function pickLocation(candidates: Partial<LocationInfo>[], lang: string): LocationInfo {
  const ordered = candidates
    .map((c, i) => ({ c, i }))
    .sort((a, b) => precisionRank(b.c) - precisionRank(a.c) || a.i - b.i)
    .map((x) => x.c);
  const out: Record<string, unknown> = {};
  for (const candidate of ordered) {
    for (const [key, value] of Object.entries(candidate)) {
      if (key === "precision" || value === undefined || value === null || value === "") continue;
      if (out[key] === undefined) out[key] = value;
    }
  }
  const location = out as Partial<LocationInfo>;
  if (location.countryCode) {
    location.countryCode = location.countryCode.toUpperCase();
    location.country = regionName(location.countryCode, lang) ?? location.country;
    if (!location.continentCode) {
      const continent = continentOf(location.countryCode);
      location.continentCode = continent.code;
      location.continent = continent.name;
    }
  }
  if (location.timezone) {
    const zone = zoneInfo(location.timezone);
    if (zone) {
      location.utcOffsetMinutes = zone.offsetMinutes;
      location.localTime = zone.localTime;
    }
  }
  const precision = location.city ? "city" : location.region ? "region" : location.countryCode ? "country" : "none";
  return { ...location, precision } as LocationInfo;
}

function mergeNetwork(parts: Partial<NetworkInfo>[]): NetworkInfo {
  const out: Record<string, unknown> = {};
  for (const part of parts) {
    for (const [key, value] of Object.entries(part)) {
      if (value !== undefined && value !== null && value !== "") out[key] = value;
    }
  }
  return out as NetworkInfo;
}

function tri(values: (boolean | undefined | null)[], forced: boolean): boolean | null {
  if (forced || values.some((v) => v === true)) return true;
  return values.some((v) => v === false) ? false : null;
}

function vote(values: (string | undefined)[]): ConsensusField | undefined {
  const clean = values.filter((v): v is string => Boolean(v));
  if (!clean.length) return undefined;
  const counts = new Map<string, number>();
  for (const v of clean) counts.set(v, (counts.get(v) ?? 0) + 1);
  const [value, agree] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  return { value, agree, total: clean.length };
}

function buildConsensus(reports: ProviderReport[]): Consensus {
  const ok = reports.filter((r) => r.ok);
  const country = vote(ok.map((r) => r.location?.countryCode?.toUpperCase()));
  const cityNames = new Map<string, string>();
  for (const r of ok) if (r.location?.city) cityNames.set(r.location.city.toLowerCase(), r.location.city);
  const cityVote = vote(ok.map((r) => r.location?.city?.toLowerCase()));
  const city = cityVote ? { ...cityVote, value: cityNames.get(cityVote.value) ?? cityVote.value } : undefined;
  const asn = vote(ok.map((r) => (r.network?.asn ? String(r.network.asn) : undefined)));
  const points = ok
    .filter((r) => typeof r.location?.latitude === "number" && typeof r.location?.longitude === "number")
    .map((r) => ({ latitude: r.location!.latitude!, longitude: r.location!.longitude! }));
  const centroid = geoMedian(points);
  const spreadKm = centroid ? Math.round(Math.max(0, ...points.map((p) => haversineKm(centroid, p)))) : 0;
  return { country, city, asn, centroid, spreadKm, agreement: country ? country.agree / country.total : 0 };
}

export function createEngine(config: EngineConfig = {}): Engine {
  const dataDir = config.dataDir ?? defaultDataDir();
  const keys = config.keys ?? {};
  const local = new LocalDatabase();
  const feedStore = new FeedStore({
    dataDir,
    refreshHours: config.feedRefreshHours ?? 12,
    mode: config.feeds ?? "cache",
    only: config.feedIds,
  });
  const resolver = makeResolver(config.dnsServers, config.dnsTimeoutMs ?? 2500);
  const timeouts = { provider: config.providerTimeoutMs ?? 5000, intel: config.intelTimeoutMs ?? 3500 };
  const lookupCache = new TTLCache<LookupResult>(config.cacheSize ?? 2000, config.cacheTtlMs ?? 600_000);
  const intelCache = new TTLCache<IntelExtras>(2000, 3_600_000);
  const remote = REMOTE_PROVIDERS.filter((p) => !config.providers || config.providers.includes(p.id));
  const allowPrivate = config.allowPrivateProbes ?? false;

  const startedAt = Date.now();
  const counters = { lookups: 0, cacheHits: 0 };
  const byCountry = new Map<string, number>();
  const byNetwork = new Map<number, { org?: string; count: number }>();
  const providerStats = new Map<string, { calls: number; failures: number; totalMs: number; lastError?: string }>();

  const ready = local.init();
  ready.catch(() => undefined);
  feedStore.start();

  function record(id: string, ok: boolean, ms: number, error?: string): void {
    const s = providerStats.get(id) ?? { calls: 0, failures: 0, totalMs: 0 };
    s.calls++;
    s.totalMs += ms;
    if (!ok) {
      s.failures++;
      s.lastError = error;
    }
    providerStats.set(id, s);
  }

  async function resolveTarget(raw: string): Promise<{ parsed: ParsedIP; text: string; resolved?: { host: string; addresses: string[] } }> {
    const cleaned = raw.trim();
    if (!cleaned) throw new InputError("Enter an IP address or hostname.");
    const literal = parseIP(stripPort(cleaned));
    if (literal) {
      const parsed = unmapIPv4(literal);
      return { parsed, text: formatIP(parsed) };
    }
    const host = extractHostname(cleaned);
    const hostLiteral = host ? parseIP(host) : null;
    if (hostLiteral) {
      const parsed = unmapIPv4(hostLiteral);
      return { parsed, text: formatIP(parsed) };
    }
    if (!host || !isValidHostname(host)) throw new InputError(`"${cleaned.slice(0, 80)}" is not a valid IP address or hostname.`);
    const found = await resolveHost(resolver, host);
    const addresses = [...found.v4, ...found.v6];
    if (!addresses.length) throw new InputError(`Could not resolve ${host}.`);
    const parsed = parseIP(addresses[0])!;
    return { parsed, text: formatIP(parsed), resolved: { host, addresses } };
  }

  function selectProviders(ids: string[] | undefined, version: 4 | 6): RemoteProvider[] {
    const explicit = ids?.filter((id) => id !== "local");
    if (ids && !explicit?.length) return [];
    const pool = explicit?.length
      ? explicit.map((id) => findProvider(id)).filter((p): p is RemoteProvider => Boolean(p))
      : remote.filter((p) => !p.keyed || p.hasKey(keys));
    return pool.filter((p) => version === 4 || p.supportsV6);
  }

  async function runProvider(provider: RemoteProvider, ip: string, lang: string, signal: AbortSignal): Promise<ProviderReport | undefined> {
    const started = performance.now();
    try {
      const data = await provider.fetch(ip, { signal, lang, keys, timeoutMs: timeouts.provider });
      const ms = Math.round(performance.now() - started);
      record(provider.id, true, ms);
      return { id: provider.id, name: provider.name, ok: true, ms, location: data.location, network: data.network, flags: data.flags };
    } catch (error) {
      if (signal.aborted) return undefined;
      const ms = Math.round(performance.now() - started);
      const message = describeError(error);
      record(provider.id, false, ms, message);
      return { id: provider.id, name: provider.name, ok: false, ms, error: message };
    }
  }

  async function raceProviders(selected: RemoteProvider[], ip: string, lang: string, want: number, signal?: AbortSignal): Promise<ProviderReport[]> {
    const controller = new AbortController();
    const combined = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
    const reports: ProviderReport[] = [];
    let successes = 0;
    await new Promise<void>((resolve) => {
      let pending = selected.length;
      if (!pending) return resolve();
      for (const provider of selected) {
        void runProvider(provider, ip, lang, combined)
          .then((report) => {
            if (report) reports.push(report);
            if (report?.ok && ++successes >= want) {
              controller.abort();
              resolve();
            }
          })
          .finally(() => {
            if (--pending === 0) resolve();
          });
      }
    });
    return [...reports];
  }

  async function getIntel(text: string, parsed: ParsedIP, signal?: AbortSignal): Promise<IntelExtras> {
    const hit = intelCache.get(text);
    if (hit) return hit;
    const extras: IntelExtras = {};
    const budget = timeouts.intel;
    const tasks: Promise<unknown>[] = [
      withTimeout(reverseLookup(resolver, text), budget, "rdns").then((names) => {
        if (names[0]) extras.hostname = names[0];
      }),
      withTimeout(cymruOrigin(resolver, parsed), budget, "cymru").then((origin) => {
        if (origin) Object.assign(extras, { route: origin.route, rir: origin.rir, allocated: origin.allocated });
      }),
      withTimeout(internetDb(text, signal), budget, "internetdb").then((exposure) => {
        extras.exposure = exposure;
      }),
    ];
    if (keys.abuseipdb) {
      tasks.push(withTimeout(abuseIpDb(text, keys.abuseipdb, signal), budget + 3000, "abuseipdb").then((r) => Object.assign(extras, r)));
    }
    if (keys.virustotal) {
      tasks.push(withTimeout(virusTotal(text, keys.virustotal, signal), budget + 4000, "virustotal").then((r) => (extras.virustotal = r)));
    }
    await Promise.allSettled(tasks);
    intelCache.set(text, extras, Object.keys(extras).length ? 3_600_000 : 60_000);
    return extras;
  }

  function buildSecurity(
    reports: ProviderReport[],
    network: NetworkInfo,
    feedResult: ReturnType<FeedStore["check"]>,
    extras: IntelExtras,
    dnsblListed?: number,
  ): SecurityInfo {
    const cls = classifyNetwork(network.asn, network.org);
    const sets = reports.filter((r) => r.ok && r.flags).map((r) => r.flags as Partial<SecurityFlags>);
    const has = (category: string) => feedResult.hits.some((h) => h.category === category);
    const flags: SecurityFlags = {
      vpn: tri(sets.map((f) => f.vpn), has("vpn") || Boolean(cls.vpnProvider)),
      proxy: tri(sets.map((f) => f.proxy), false),
      tor: tri(sets.map((f) => f.tor), has("tor")),
      hosting: tri(sets.map((f) => f.hosting), has("datacenter") || cls.hosting || Boolean(feedResult.cloud)),
      abuser: tri(sets.map((f) => f.abuser), has("attacker") || has("malware")),
      crawler: tri(sets.map((f) => f.crawler), false),
      mobile: tri(sets.map((f) => f.mobile), cls.mobile),
      provider: sets.map((f) => f.provider).find(Boolean) ?? cls.vpnProvider,
    };
    const risk = assessRisk({
      flags,
      feeds: feedResult.hits,
      cdn: cls.cdn,
      abuseConfidence: extras.abuseConfidence,
      virustotalMalicious: extras.virustotal?.malicious,
      exposure: extras.exposure,
      dnsblListed,
    });
    return {
      ...flags,
      ...risk,
      feeds: feedResult.hits,
      cloud: feedResult.cloud ?? (cls.cloudProvider ? { provider: cls.cloudProvider } : undefined),
      abuseConfidence: extras.abuseConfidence,
      abuseReports: extras.abuseReports,
    };
  }

  function emptySecurity(): SecurityInfo {
    return {
      vpn: null,
      proxy: null,
      tor: null,
      hosting: null,
      abuser: null,
      crawler: null,
      mobile: null,
      score: 0,
      level: "low",
      reasons: [],
      feeds: [],
    };
  }

  async function lookup(target: string, options: LookupOptions = {}): Promise<LookupResult> {
    const started = performance.now();
    const elapsed = () => Math.round(performance.now() - started);
    const emit = options.onStep ?? (() => undefined);
    const lang = normalizeLang(options.lang);
    const strategy = options.strategy ?? "fallback";
    const wantIntel = options.intel ?? true;

    emit({ id: "parse", label: "Parse target", status: "start" });
    const { parsed, text, resolved } = await resolveTarget(target);
    emit({ id: "parse", label: "Parse target", status: "ok", ms: elapsed(), detail: resolved ? `${resolved.host} → ${text}` : text });

    counters.lookups++;
    const kind = classifyIP(parsed);
    const cacheKey = [text, lang, strategy, wantIntel ? 1 : 0, (options.providers ?? []).join(",")].join("|");
    if (!options.fresh) {
      const hit = lookupCache.get(cacheKey);
      if (hit) {
        counters.cacheHits++;
        for (const id of ["local", "providers", "feeds", "intel", "enrich"]) emit({ id, label: id, status: "skip", detail: "cached" });
        return { ...hit, query: target, resolved, cached: true, elapsedMs: elapsed() };
      }
    }

    const base = { query: target, ip: text, version: parsed.version, kind, resolved, generatedAt: new Date().toISOString() };
    if (kind !== "public") {
      return {
        ...base,
        location: { precision: "none" },
        network: {},
        security: emptySecurity(),
        providers: [],
        sources: [],
        cached: false,
        elapsedMs: elapsed(),
        notes: [KIND_NOTES[kind]],
      };
    }

    await ready;
    emit({ id: "local", label: "Offline database", status: "start" });
    const localStarted = performance.now();
    const localRes = local.lookup(parsed, lang);
    const localReport: ProviderReport = {
      id: "local",
      name: "Local database",
      ok: localRes.found,
      ms: Math.round(performance.now() - localStarted),
      location: localRes.location,
      network: localRes.network,
      error: localRes.found ? undefined : "no record",
    };
    emit({ id: "local", label: "Offline database", status: localRes.found ? "ok" : "fail", ms: localReport.ms });

    let remoteReports: ProviderReport[] = [];
    const notes: string[] = [];
    let selected: RemoteProvider[] = [];
    if (strategy !== "local") {
      selected = selectProviders(options.providers, parsed.version);
      emit({ id: "providers", label: `Remote providers (${selected.length})`, status: "start" });
      const providersStarted = performance.now();
      remoteReports = await raceProviders(selected, text, lang, strategy === "merge" ? 2 : 1, options.signal);
      const okIds = remoteReports.filter((r) => r.ok).map((r) => r.id);
      emit({
        id: "providers",
        label: "Remote providers",
        status: okIds.length ? "ok" : "fail",
        ms: Math.round(performance.now() - providersStarted),
        detail: okIds.join(", ") || remoteReports.find((r) => r.error)?.error,
      });
      if (!okIds.length && selected.length) {
        notes.push(`Remote providers were unreachable (${remoteReports.find((r) => r.error)?.error ?? "no response"}). Showing offline data.`);
      }
    } else {
      emit({ id: "providers", label: "Remote providers", status: "skip" });
    }

    emit({ id: "feeds", label: "Threat feeds", status: "start" });
    const feedResult = feedStore.check(parsed);
    emit({ id: "feeds", label: "Threat feeds", status: "ok", detail: `${feedResult.hits.length} hit${feedResult.hits.length === 1 ? "" : "s"}` });

    let extras: IntelExtras = {};
    if (wantIntel) {
      emit({ id: "intel", label: "Network intelligence", status: "start" });
      const intelStarted = performance.now();
      extras = await getIntel(text, parsed, options.signal);
      emit({ id: "intel", label: "Network intelligence", status: Object.keys(extras).length ? "ok" : "fail", ms: Math.round(performance.now() - intelStarted) });
    } else {
      emit({ id: "intel", label: "Network intelligence", status: "skip" });
    }

    emit({ id: "enrich", label: "Enrich and score", status: "start" });
    const order = new Map(selected.map((p, i) => [p.id, i]));
    const okRemote = remoteReports.filter((r) => r.ok).sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
    const location = pickLocation([localReport.location ?? {}, ...okRemote.map((r) => r.location ?? {})], lang);
    const network = mergeNetwork([localReport.network ?? {}, ...[...okRemote].reverse().map((r) => r.network ?? {})]);
    if (extras.route) network.route = extras.route;
    if (extras.rir) network.rir = extras.rir;
    if (extras.hostname) network.hostname = extras.hostname;
    const cls = classifyNetwork(network.asn, network.org);
    if (!network.type || network.type === "unknown") network.type = cls.type;
    const security = buildSecurity([localReport, ...okRemote], network, feedResult, extras);
    const country = countryInfo(location.countryCode, lang);
    const astro = typeof location.latitude === "number" && typeof location.longitude === "number" ? astroInfo(location.latitude, location.longitude) : undefined;
    if (location.precision === "country" && location.latitude !== undefined) notes.push("Coordinates are approximate: only country-level data is available for this address.");
    if (location.precision === "none") notes.push("No geolocation record exists for this address.");
    const sources = ["local", ...okRemote.map((r) => r.id)];
    if (feedResult.hits.length || feedResult.cloud) sources.push("feeds");
    if (extras.exposure) sources.push("internetdb");
    if (extras.rir) sources.push("cymru");
    emit({ id: "enrich", label: "Enrich and score", status: "ok", ms: elapsed() });

    const result: LookupResult = {
      ...base,
      location,
      network,
      security,
      exposure: extras.exposure,
      country,
      astro,
      providers: [localReport, ...remoteReports.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))],
      sources,
      cached: false,
      elapsedMs: elapsed(),
      notes,
    };
    lookupCache.set(cacheKey, result, okRemote.length || strategy === "local" || !selected.length ? undefined : 60_000);
    if (location.countryCode) byCountry.set(location.countryCode, (byCountry.get(location.countryCode) ?? 0) + 1);
    if (network.asn) {
      const entry = byNetwork.get(network.asn) ?? { org: network.org, count: 0 };
      entry.count++;
      byNetwork.set(network.asn, entry);
    }
    return result;
  }

  async function compare(target: string, options: { lang?: string; providers?: string[] } = {}): Promise<CompareResult> {
    const started = performance.now();
    const { parsed, text } = await resolveTarget(target);
    if (classifyIP(parsed) !== "public") throw new InputError("Comparison needs a public address.");
    await ready;
    const lang = normalizeLang(options.lang);
    const localStarted = performance.now();
    const localRes = local.lookup(parsed, lang);
    const localReport: ProviderReport = {
      id: "local",
      name: "Local database",
      ok: localRes.found,
      ms: Math.round(performance.now() - localStarted),
      location: localRes.location,
      network: localRes.network,
      error: localRes.found ? undefined : "no record",
    };
    const ids = options.providers ?? remote.map((p) => p.id);
    const selected = selectProviders(ids, parsed.version).filter((p) => !p.keyed || p.hasKey(keys));
    const controller = new AbortController();
    const reports = (await Promise.all(selected.map((p) => runProvider(p, text, lang, controller.signal)))).filter(
      (r): r is ProviderReport => Boolean(r),
    );
    const all = [localReport, ...reports];
    const geo = all.filter((r) => r.ok && typeof r.location?.latitude === "number" && typeof r.location?.longitude === "number");
    const distancesKm: Record<string, Record<string, number>> = {};
    for (const a of geo) {
      distancesKm[a.id] = {};
      for (const b of geo) {
        if (a.id === b.id) continue;
        distancesKm[a.id][b.id] = Math.round(
          haversineKm(
            { latitude: a.location!.latitude!, longitude: a.location!.longitude! },
            { latitude: b.location!.latitude!, longitude: b.location!.longitude! },
          ),
        );
      }
    }
    return { ip: text, reports: all, consensus: buildConsensus(all), distancesKm, elapsedMs: Math.round(performance.now() - started) };
  }

  async function batch(
    targets: string[],
    options: LookupOptions & { concurrency?: number } = {},
    onItem?: (index: number, item: BatchItem) => void,
  ): Promise<BatchItem[]> {
    const items: BatchItem[] = new Array(targets.length);
    let next = 0;
    const worker = async () => {
      for (;;) {
        const index = next++;
        if (index >= targets.length) return;
        const query = targets[index];
        let item: BatchItem;
        try {
          item = { query, result: await lookup(query, options) };
        } catch (error) {
          item = { query, error: error instanceof Error ? error.message : String(error) };
        }
        items[index] = item;
        onItem?.(index, item);
      }
    };
    await Promise.all(Array.from({ length: Math.min(options.concurrency ?? 6, targets.length) }, worker));
    return items;
  }

  async function dns(host: string, types?: string[]): Promise<DnsResult> {
    const name = extractHostname(host);
    if (!name) throw new InputError("Enter a hostname.");
    const literal = parseIP(name);
    if (literal) return lookupDns(resolver, formatIP(unmapIPv4(literal)), ["PTR"]);
    if (!isValidHostname(name)) throw new InputError(`"${host.slice(0, 80)}" is not a valid hostname.`);
    const wanted = (types?.length ? types.map((t) => t.toUpperCase()) : DEFAULT_DNS_TYPES) as DnsType[];
    return lookupDns(resolver, name, wanted);
  }

  async function whois(target: string): Promise<WhoisResult> {
    const text = target.trim();
    if (/^AS\d+$/i.test(text)) return rdap("asn", text);
    const literal = parseIP(stripPort(text));
    if (literal) return rdap("ip", formatIP(unmapIPv4(literal)));
    const host = extractHostname(text);
    if (!host || !isValidHostname(host)) throw new InputError(`"${text.slice(0, 80)}" is not a valid IP, ASN or domain.`);
    const labels = host.split(".");
    let lastError: unknown;
    for (let i = 0; i <= Math.min(2, labels.length - 2); i++) {
      try {
        return await rdap("domain", labels.slice(i).join("."));
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError instanceof Error ? lastError : new Error("RDAP lookup failed");
  }

  async function asn(input: string | number): Promise<AsnResult> {
    const text = String(input).trim();
    const direct = text.match(/^(?:AS)?(\d{1,10})$/i);
    let number: number | undefined = direct ? Number(direct[1]) : undefined;
    let route: string | undefined;
    if (number === undefined) {
      const { parsed } = await resolveTarget(text);
      await ready;
      const found = local.lookup(parsed);
      number = found.network.asn;
      route = found.network.route;
      if (!number) throw new InputError("No ASN is known for this address.");
    }
    return asnLookup(number, route);
  }

  async function blocklist(target: string): Promise<BlocklistResult> {
    const started = performance.now();
    const text = target.trim();
    const literal = parseIP(stripPort(text));
    if (literal) {
      const parsed = unmapIPv4(literal);
      if (classifyIP(parsed) !== "public") throw new InputError("Blocklists only cover public addresses.");
      const zones = config.dnsblZones ?? (parsed.version === 4 ? IP_ZONES : IPV6_ZONES);
      const entries = await checkDnsbl(resolver, reverseLabels(parsed), zones);
      const feedHits = feedStore.check(parsed).hits;
      return summarizeBlocklist(text, formatIP(parsed), "ip", entries, feedHits, started);
    }
    const host = extractHostname(text);
    if (!host || !isValidHostname(host)) throw new InputError(`"${text.slice(0, 80)}" is not a valid IP or domain.`);
    const entries = await checkDnsbl(resolver, host, DOMAIN_ZONES);
    return summarizeBlocklist(text, undefined, "domain", entries, [], started);
  }

  function summarizeBlocklist(
    target: string,
    ip: string | undefined,
    kind: "ip" | "domain",
    entries: BlocklistResult["entries"],
    feeds: BlocklistResult["feeds"],
    started: number,
  ): BlocklistResult {
    return {
      target,
      ip,
      kind,
      listed: entries.filter((e) => e.listed).length,
      checked: entries.filter((e) => !e.error).length,
      failed: entries.filter((e) => e.error).length,
      entries: entries.sort((a, b) => Number(b.listed) - Number(a.listed) || a.zone.localeCompare(b.zone)),
      feeds,
      elapsedMs: Math.round(performance.now() - started),
    };
  }

  async function ports(target: string, list: number[]): Promise<PortsResult> {
    const { ip } = await resolveProbeTarget(target, resolver, allowPrivate);
    return scanPorts(target, ip, list);
  }

  async function ping(target: string, options: { port?: number; count?: number } = {}): Promise<PingResult> {
    const { ip } = await resolveProbeTarget(target, resolver, allowPrivate);
    return tcpPing(target, ip, options);
  }

  function enrichHop(hop: TraceHop): TraceHop {
    if (!hop.ip) return hop;
    const parsed = parseIP(hop.ip);
    if (!parsed) return hop;
    const ip = unmapIPv4(parsed);
    const kind = classifyIP(ip);
    if (kind !== "public") return { ...hop, kind };
    const found = local.lookup(ip, "en");
    const { countryCode, country, city, latitude, longitude } = found.location;
    return { ...hop, kind, location: { countryCode, country, city, latitude, longitude }, asn: found.network.asn, org: found.network.org };
  }

  async function* trace(target: string, options: TraceOptions = {}): AsyncGenerator<TraceHop> {
    const { ip } = await resolveProbeTarget(target, resolver, allowPrivate);
    await ready;
    for await (const hop of traceRoute(ip, options)) yield enrichHop(hop);
  }

  async function email(raw: string): Promise<EmailAnalysis> {
    if (!raw.trim()) throw new InputError("Paste the raw email headers.");
    await ready;
    const analysis = analyzeEmail(raw);
    for (const hop of analysis.hops) {
      const literal = hop.ip ? parseIP(hop.ip) : null;
      if (!literal) continue;
      const ip = unmapIPv4(literal);
      if (classifyIP(ip) !== "public") continue;
      const found = local.lookup(ip, "en");
      hop.location = {
        countryCode: found.location.countryCode,
        country: found.location.country,
        city: found.location.city,
        latitude: found.location.latitude,
        longitude: found.location.longitude,
      };
      hop.asn = found.network.asn;
      hop.org = found.network.org;
    }
    if (analysis.originIp) {
      const origin = parseIP(analysis.originIp);
      if (origin) {
        const feedHits = feedStore.check(unmapIPv4(origin)).hits.filter((h) => h.category === "attacker" || h.category === "malware" || h.category === "spam");
        if (feedHits.length) {
          analysis.findings.push({ level: "bad", text: `Originating address ${analysis.originIp} is listed on ${feedHits.map((h) => h.name).join(", ")}` });
          analysis.verdict = "malicious";
        }
      }
    }
    return analysis;
  }

  function providers(): ProviderStatus[] {
    const stat = (id: string) => providerStats.get(id) ?? { calls: 0, failures: 0, totalMs: 0 };
    const rows: ProviderStatus[] = [
      { id: "local", name: "Local database", kind: "local", enabled: true, keyed: false, configured: true, free: "offline, bundled", calls: 0, failures: 0, avgMs: 0 },
    ];
    for (const p of REMOTE_PROVIDERS) {
      const s = stat(p.id);
      rows.push({
        id: p.id,
        name: p.name,
        kind: "remote",
        enabled: remote.includes(p),
        keyed: p.keyed,
        configured: p.hasKey(keys),
        free: p.free,
        calls: s.calls,
        failures: s.failures,
        avgMs: s.calls ? Math.round(s.totalMs / s.calls) : 0,
        lastError: s.lastError,
      });
    }
    return rows;
  }

  function stats(): StatsSnapshot {
    const meta: LocalMeta = local.meta();
    return {
      startedAt: new Date(startedAt).toISOString(),
      uptimeSec: Math.round((Date.now() - startedAt) / 1000),
      lookups: counters.lookups,
      cacheHits: counters.cacheHits,
      cacheSize: lookupCache.size,
      topCountries: [...byCountry.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([code, count]) => ({ code, count })),
      topNetworks: [...byNetwork.entries()].sort((a, b) => b[1].count - a[1].count).slice(0, 10).map(([asnNumber, v]) => ({ asn: asnNumber, org: v.org, count: v.count })),
      providers: providers(),
      database: meta,
    };
  }

  async function me(clientIp: string | undefined, options: LookupOptions = {}): Promise<LookupResult> {
    const literal = clientIp ? parseIP(stripPort(clientIp.trim())) : null;
    const direct = literal ? unmapIPv4(literal) : null;
    if (direct && classifyIP(direct) === "public") return lookup(formatIP(direct), options);
    const detected = await detectPublicIp(options.signal);
    if (!detected) return lookup(clientIp?.trim() || "127.0.0.1", options);
    const result = await lookup(detected, options);
    return { ...result, notes: [...result.notes, "Your connection is local, so the public address of this machine was used."] };
  }

  return {
    ready,
    lookup,
    me,
    intel: async (ip) => {
      const { parsed, text } = await resolveTarget(ip);
      return getIntel(text, parsed);
    },
    compare,
    batch,
    dns,
    reverse: async (ip) => {
      const parsed = parseIP(stripPort(ip.trim()));
      if (!parsed) throw new InputError("Enter an IP address.");
      return reverseLookup(resolver, formatIP(unmapIPv4(parsed)));
    },
    whois,
    asn,
    blocklist,
    ports,
    ping,
    trace,
    email,
    providers,
    feeds: () => feedStore.status(),
    stats,
    refreshFeeds: () => feedStore.refresh(),
    close: () => feedStore.stop(),
  };
}
