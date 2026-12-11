import type { Resolver } from "node:dns/promises";
import { fetchJson, HttpError } from "../http";
import { reverseLabels, type ParsedIP } from "../net/ip";
import type { ExposureInfo, IntelExtras } from "../types";

export interface CymruOrigin {
  asn?: number;
  route?: string;
  rir?: string;
  allocated?: string;
}

export async function cymruOrigin(resolver: Resolver, ip: ParsedIP): Promise<CymruOrigin | undefined> {
  const zone = ip.version === 4 ? "origin.asn.cymru.com" : "origin6.asn.cymru.com";
  const records = await resolver.resolveTxt(`${reverseLabels(ip)}.${zone}`);
  const line = records[0]?.join("");
  if (!line) return undefined;
  const [asn, route, , rir, allocated] = line.split("|").map((part) => part.trim());
  const first = Number(asn?.split(/\s+/)[0]);
  return {
    asn: Number.isFinite(first) ? first : undefined,
    route: route || undefined,
    rir: rir || undefined,
    allocated: allocated || undefined,
  };
}

export async function internetDb(ip: string, signal?: AbortSignal): Promise<ExposureInfo> {
  try {
    const d = await fetchJson<{ ports?: number[]; hostnames?: string[]; tags?: string[]; vulns?: string[]; cpes?: string[] }>(
      `https://internetdb.shodan.io/${encodeURIComponent(ip)}`,
      { timeoutMs: 5000, signal },
    );
    return {
      ports: d.ports ?? [],
      hostnames: d.hostnames ?? [],
      tags: d.tags ?? [],
      vulns: d.vulns ?? [],
      cpes: d.cpes ?? [],
    };
  } catch (error) {
    if (error instanceof HttpError && error.status === 404) return { ports: [], hostnames: [], tags: [], vulns: [], cpes: [] };
    throw error;
  }
}

export async function abuseIpDb(ip: string, key: string, signal?: AbortSignal): Promise<Pick<IntelExtras, "abuseConfidence" | "abuseReports">> {
  const d = await fetchJson<{ data?: { abuseConfidenceScore?: number; totalReports?: number } }>(
    `https://api.abuseipdb.com/api/v2/check?ipAddress=${encodeURIComponent(ip)}&maxAgeInDays=90`,
    { headers: { Key: key, accept: "application/json" }, timeoutMs: 6000, signal },
  );
  return { abuseConfidence: d.data?.abuseConfidenceScore, abuseReports: d.data?.totalReports };
}

export async function virusTotal(ip: string, key: string, signal?: AbortSignal): Promise<IntelExtras["virustotal"]> {
  const d = await fetchJson<{
    data?: { attributes?: { last_analysis_stats?: Record<string, number>; reputation?: number } };
  }>(`https://www.virustotal.com/api/v3/ip_addresses/${encodeURIComponent(ip)}`, {
    headers: { "x-apikey": key },
    timeoutMs: 8000,
    signal,
  });
  const stats = d.data?.attributes?.last_analysis_stats ?? {};
  return {
    malicious: stats.malicious ?? 0,
    suspicious: stats.suspicious ?? 0,
    harmless: stats.harmless ?? 0,
    undetected: stats.undetected ?? 0,
    reputation: d.data?.attributes?.reputation,
  };
}
