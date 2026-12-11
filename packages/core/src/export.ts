import type { LookupResult } from "./types";

export type FlatValue = string | number | boolean | null;
export type FlatRow = Record<string, FlatValue>;

export const FLAT_COLUMNS = [
  "query",
  "ip",
  "version",
  "country_code",
  "country",
  "region",
  "city",
  "postal_code",
  "latitude",
  "longitude",
  "precision",
  "timezone",
  "asn",
  "org",
  "route",
  "network_type",
  "hostname",
  "risk_score",
  "risk_level",
  "vpn",
  "proxy",
  "tor",
  "hosting",
  "abuser",
  "open_ports",
  "sources",
] as const;

export function flatten(r: LookupResult): FlatRow {
  return {
    query: r.query,
    ip: r.ip,
    version: r.version,
    country_code: r.location.countryCode ?? null,
    country: r.location.country ?? null,
    region: r.location.region ?? null,
    city: r.location.city ?? null,
    postal_code: r.location.postalCode ?? null,
    latitude: r.location.latitude ?? null,
    longitude: r.location.longitude ?? null,
    precision: r.location.precision,
    timezone: r.location.timezone ?? null,
    asn: r.network.asn ?? null,
    org: r.network.org ?? null,
    route: r.network.route ?? null,
    network_type: r.network.type ?? null,
    hostname: r.network.hostname ?? null,
    risk_score: r.security.score,
    risk_level: r.security.level,
    vpn: r.security.vpn,
    proxy: r.security.proxy,
    tor: r.security.tor,
    hosting: r.security.hosting,
    abuser: r.security.abuser,
    open_ports: r.exposure?.ports.join(" ") ?? null,
    sources: r.sources.join(" "),
  };
}

function csvCell(value: FlatValue): string {
  if (value === null) return "";
  let text = String(value);
  if (typeof value === "string" && /^[=+@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(results: LookupResult[]): string {
  const rows = results.map(flatten);
  return [FLAT_COLUMNS.join(","), ...rows.map((row) => FLAT_COLUMNS.map((c) => csvCell(row[c])).join(","))].join("\n");
}

export function toNdjson(results: LookupResult[]): string {
  return results.map((r) => JSON.stringify(r)).join("\n");
}

const hasPoint = (r: LookupResult) => typeof r.location.latitude === "number" && typeof r.location.longitude === "number";

export function toGeoJson(results: LookupResult[]) {
  return {
    type: "FeatureCollection" as const,
    features: results.filter(hasPoint).map((r) => ({
      type: "Feature" as const,
      geometry: { type: "Point" as const, coordinates: [r.location.longitude!, r.location.latitude!] },
      properties: flatten(r),
    })),
  };
}

const xml = (text: string) => text.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!);

export function toKml(results: LookupResult[]): string {
  const marks = results
    .filter(hasPoint)
    .map((r) => {
      const place = [r.location.city, r.location.region, r.location.country].filter(Boolean).join(", ");
      const detail = [r.network.asn ? `AS${r.network.asn}` : "", r.network.org ?? "", `risk ${r.security.score}`].filter(Boolean).join(" · ");
      return `<Placemark><name>${xml(r.ip)}</name><description>${xml([place, detail].filter(Boolean).join(" — "))}</description><Point><coordinates>${r.location.longitude},${r.location.latitude},0</coordinates></Point></Placemark>`;
    })
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Tracker export</name>${marks}</Document></kml>`;
}

const mdCell = (value: unknown) => String(value ?? "-").replace(/\|/g, "\\|").replace(/\n/g, " ");

export function toMarkdown(results: LookupResult[]): string {
  const head = "| IP | Location | Network | Type | Risk |\n| --- | --- | --- | --- | --- |";
  const rows = results.map((r) => {
    const place = [r.location.city, r.location.country].filter(Boolean).join(", ") || "-";
    const network = [r.network.asn ? `AS${r.network.asn}` : "", r.network.org ?? ""].filter(Boolean).join(" ") || "-";
    return `| ${mdCell(r.ip)} | ${mdCell(place)} | ${mdCell(network)} | ${mdCell(r.network.type)} | ${r.security.score} ${mdCell(r.security.level)} |`;
  });
  return [head, ...rows].join("\n");
}

function yamlScalar(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  const text = String(value);
  return /^[\w./@+-][\w ./@+:-]*$/.test(text) && !/^(true|false|null|yes|no|on|off|~|[\d.+-]+)$/i.test(text) && !text.endsWith(" ") ? text : JSON.stringify(text);
}

export function toYaml(value: unknown, depth = 0): string {
  const pad = "  ".repeat(depth);
  if (Array.isArray(value)) {
    if (!value.length) return "[]";
    return value
      .map((item) => {
        if (item !== null && typeof item === "object") {
          const inner = toYaml(item, depth + 1).split("\n");
          return `${pad}- ${inner[0].trimStart()}${inner.length > 1 ? `\n${inner.slice(1).join("\n")}` : ""}`;
        }
        return `${pad}- ${yamlScalar(item)}`;
      })
      .join("\n");
  }
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined);
    if (!entries.length) return "{}";
    return entries
      .map(([key, v]) => {
        if (v !== null && typeof v === "object" && (Array.isArray(v) ? v.length : Object.keys(v).length)) return `${pad}${key}:\n${toYaml(v, depth + 1)}`;
        return `${pad}${key}: ${v !== null && typeof v === "object" ? toYaml(v) : yamlScalar(v)}`;
      })
      .join("\n");
  }
  return `${pad}${yamlScalar(value)}`;
}
