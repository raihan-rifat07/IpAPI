import { fetchJson } from "../http";
import type { AsnResult } from "../types";

type Json = Record<string, any>;

async function ripe(endpoint: string, resource: string, extra = ""): Promise<Json> {
  const url = `https://stat.ripe.net/data/${endpoint}/data.json?resource=${encodeURIComponent(resource)}${extra}&sourceapp=tracker`;
  const body = await fetchJson<{ data: Json }>(url, { timeoutMs: 15000 });
  return body.data ?? {};
}

export async function asnLookup(asn: number, samplePrefix?: string): Promise<AsnResult> {
  const resource = `AS${asn}`;
  let failures = 0;
  let lastError: unknown;
  const safe = (promise: Promise<Json>): Promise<Json> =>
    promise.catch((error) => {
      failures++;
      lastError = error;
      return {} as Json;
    });
  const [overview, prefixes, neighbours] = await Promise.all([
    safe(ripe("as-overview", resource)),
    safe(ripe("announced-prefixes", resource)),
    safe(ripe("asn-neighbours", resource)),
  ]);
  if (failures === 3) throw lastError;
  const list: string[] = (prefixes.prefixes ?? []).map((p: Json) => String(p.prefix));
  const v4 = list.filter((p) => !p.includes(":"));
  const v6 = list.filter((p) => p.includes(":"));
  const pickNeighbours = (type: string) =>
    (neighbours.neighbours ?? [])
      .filter((n: Json) => n.type === type)
      .map((n: Json) => ({ asn: Number(n.asn), power: Number(n.power ?? 0) }))
      .sort((a: { power: number }, b: { power: number }) => b.power - a.power)
      .slice(0, 50);
  let rpki: AsnResult["rpki"];
  const probe = samplePrefix ?? v4[0] ?? v6[0];
  if (probe) {
    const check = await ripe("rpki-validation", resource, `&prefix=${encodeURIComponent(probe)}`).catch(() => undefined);
    if (check?.status) rpki = { prefix: probe, status: String(check.status) };
  }
  const counts = neighbours.neighbour_counts;
  return {
    asn,
    holder: overview.holder,
    announced: overview.announced,
    block: overview.block ? { resource: overview.block.resource, name: overview.block.name, description: overview.block.desc } : undefined,
    prefixes: { v4: v4.slice(0, 300), v6: v6.slice(0, 300) },
    prefixCount: list.length,
    upstreams: pickNeighbours("left"),
    downstreams: pickNeighbours("right"),
    neighbourCounts: counts ? { left: counts.left ?? 0, right: counts.right ?? 0, unique: counts.unique ?? 0 } : undefined,
    rpki,
  };
}
