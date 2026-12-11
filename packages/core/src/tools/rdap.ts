import { fetchJson } from "../http";
import type { WhoisEntity, WhoisResult } from "../types";

type Json = Record<string, any>;

function vcardValue(entity: Json, field: string): string | undefined {
  const rows: unknown[][] = entity.vcardArray?.[1] ?? [];
  const row = rows.find((r) => r[0] === field);
  if (!row) return undefined;
  const value = row[3];
  if (Array.isArray(value)) return value.filter(Boolean).join(", ") || undefined;
  const label = (row[1] as Json | undefined)?.label;
  return (typeof value === "string" && value) || (typeof label === "string" ? label.replace(/\n/g, ", ") : undefined);
}

function flattenEntities(entities: Json[] | undefined, out: WhoisEntity[] = []): WhoisEntity[] {
  for (const entity of entities ?? []) {
    out.push({
      roles: entity.roles ?? [],
      handle: entity.handle,
      name: vcardValue(entity, "fn") ?? vcardValue(entity, "org"),
      email: vcardValue(entity, "email"),
      phone: vcardValue(entity, "tel")?.replace(/^tel:/, ""),
      address: vcardValue(entity, "adr"),
    });
    flattenEntities(entity.entities, out);
  }
  return out;
}

function cidrsOf(data: Json): string[] {
  const list: Json[] = data.cidr0_cidrs ?? [];
  return list.map((c) => `${c.v4prefix ?? c.v6prefix}/${c.length}`);
}

export async function rdap(kind: "ip" | "domain" | "asn", query: string): Promise<WhoisResult> {
  const path = kind === "asn" ? `autnum/${query.replace(/^AS/i, "")}` : `${kind}/${encodeURIComponent(query)}`;
  const data = await fetchJson<Json>(`https://rdap.org/${path}`, {
    timeoutMs: 12000,
    headers: { accept: "application/rdap+json, application/json" },
  });
  const entities = flattenEntities(data.entities).filter((e) => e.name || e.email || e.phone);
  const registrar = entities.find((e) => e.roles.includes("registrar"))?.name;
  const remarks: string[] = (data.remarks ?? []).flatMap((r: Json) => r.description ?? []).slice(0, 6);
  return {
    kind,
    query,
    handle: data.handle,
    name: data.name ?? data.ldhName,
    type: data.type,
    country: data.country,
    range: data.startAddress ? { start: data.startAddress, end: data.endAddress } : undefined,
    cidrs: cidrsOf(data),
    status: data.status ?? [],
    events: (data.events ?? []).map((e: Json) => ({ action: e.eventAction, date: e.eventDate })),
    entities,
    nameservers: (data.nameservers ?? []).map((n: Json) => String(n.ldhName ?? "").toLowerCase()).filter(Boolean),
    registrar,
    dnssec: data.secureDNS ? Boolean(data.secureDNS.delegationSigned) : undefined,
    remarks,
    source: "rdap.org",
  };
}
