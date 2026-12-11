import { Resolver } from "node:dns/promises";
import { fetchJson } from "./http";
import type { DnsRecord, DnsResult } from "./types";

export const DNS_TYPES = ["A", "AAAA", "CNAME", "MX", "NS", "TXT", "SOA", "CAA", "SRV"] as const;
export type DnsType = (typeof DNS_TYPES)[number] | "PTR";

export const DEFAULT_DNS_TYPES: DnsType[] = ["A", "AAAA", "CNAME", "MX", "NS", "TXT", "SOA", "CAA"];

const EMPTY_CODES = new Set(["ENODATA", "ENOTFOUND", "ENOTIMP"]);

export function makeResolver(servers?: string[], timeout = 2500): Resolver {
  const resolver = new Resolver({ timeout, tries: 1 });
  if (servers?.length) resolver.setServers(servers);
  return resolver;
}

async function nativeQuery(resolver: Resolver, host: string, type: DnsType): Promise<DnsRecord[]> {
  switch (type) {
    case "A":
      return (await resolver.resolve4(host, { ttl: true })).map((r) => ({ type, name: host, value: r.address, ttl: r.ttl }));
    case "AAAA":
      return (await resolver.resolve6(host, { ttl: true })).map((r) => ({ type, name: host, value: r.address, ttl: r.ttl }));
    case "MX":
      return (await resolver.resolveMx(host))
        .sort((a, b) => a.priority - b.priority)
        .map((r) => ({ type, name: host, value: r.exchange, priority: r.priority }));
    case "NS":
      return (await resolver.resolveNs(host)).map((value) => ({ type, name: host, value }));
    case "CNAME":
      return (await resolver.resolveCname(host)).map((value) => ({ type, name: host, value }));
    case "TXT":
      return (await resolver.resolveTxt(host)).map((chunks) => ({ type, name: host, value: chunks.join("") }));
    case "SOA": {
      const s = await resolver.resolveSoa(host);
      return [{ type, name: host, value: `${s.nsname} ${s.hostmaster} ${s.serial} ${s.refresh} ${s.retry} ${s.expire} ${s.minttl}` }];
    }
    case "CAA":
      return (await resolver.resolveCaa(host)).map((r) => {
        const tag = r.issue !== undefined ? "issue" : r.issuewild !== undefined ? "issuewild" : r.iodef !== undefined ? "iodef" : "tag";
        const value = r.issue ?? r.issuewild ?? r.iodef ?? "";
        return { type, name: host, value: `${r.critical ? 128 : 0} ${tag} "${value}"` };
      });
    case "SRV":
      return (await resolver.resolveSrv(host)).map((r) => ({ type, name: host, value: `${r.priority} ${r.weight} ${r.port} ${r.name}`, priority: r.priority }));
    case "PTR":
      return (await resolver.reverse(host)).map((value) => ({ type, name: host, value }));
  }
}

const DOH_TYPES: Record<number, string> = { 1: "A", 2: "NS", 5: "CNAME", 6: "SOA", 12: "PTR", 15: "MX", 16: "TXT", 28: "AAAA", 33: "SRV", 257: "CAA" };

async function dohQuery(host: string, type: DnsType): Promise<DnsRecord[]> {
  const data = await fetchJson<{ Answer?: { name: string; type: number; TTL: number; data: string }[] }>(
    `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=${type}`,
    { headers: { accept: "application/dns-json" }, timeoutMs: 4000 },
  );
  return (data.Answer ?? [])
    .filter((a) => DOH_TYPES[a.type] === type)
    .map((a) => {
      const clean = a.data.replace(/\.$/, "");
      if (type === "MX") {
        const [priority, exchange] = clean.split(" ");
        return { type, name: host, value: exchange, ttl: a.TTL, priority: Number(priority) };
      }
      if (type === "TXT") return { type, name: host, value: a.data.replace(/^"|"$/g, "").replace(/" "/g, ""), ttl: a.TTL };
      return { type, name: host, value: clean, ttl: a.TTL };
    });
}

async function query(resolver: Resolver, host: string, type: DnsType): Promise<{ records: DnsRecord[]; error?: string }> {
  try {
    return { records: await nativeQuery(resolver, host, type) };
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code && EMPTY_CODES.has(code)) return { records: [] };
    try {
      return { records: await dohQuery(host, type) };
    } catch {
      return { records: [], error: code ?? (error instanceof Error ? error.message : String(error)) };
    }
  }
}

export async function lookupDns(resolver: Resolver, host: string, types: DnsType[] = DEFAULT_DNS_TYPES): Promise<DnsResult> {
  const started = performance.now();
  const results = await Promise.all(types.map((type) => query(resolver, host, type).then((r) => ({ type, ...r }))));
  const errors: Record<string, string> = {};
  const records: DnsRecord[] = [];
  for (const r of results) {
    records.push(...r.records);
    if (r.error) errors[r.type] = r.error;
  }
  return {
    host,
    records,
    errors,
    resolver: resolver.getServers()[0] ?? "system",
    elapsedMs: Math.round(performance.now() - started),
  };
}

export async function resolveHost(resolver: Resolver, host: string): Promise<{ v4: string[]; v6: string[] }> {
  const [a, aaaa] = await Promise.all([query(resolver, host, "A"), query(resolver, host, "AAAA")]);
  return { v4: a.records.map((r) => r.value), v6: aaaa.records.map((r) => r.value) };
}

export async function reverseLookup(resolver: Resolver, ip: string): Promise<string[]> {
  try {
    return await resolver.reverse(ip);
  } catch {
    return [];
  }
}
