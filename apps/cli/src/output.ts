import { toCsv, toGeoJson, toKml, toMarkdown, toNdjson, toYaml, flatten } from "@tracker/core/export";
import type { LookupResult } from "@tracker/core";
import { renderLookup } from "./render";

export const FORMATS = ["table", "json", "yaml", "csv", "ndjson", "geojson", "kml", "md"] as const;
export type Format = (typeof FORMATS)[number];

export function pickField(value: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((acc, key) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[key] : undefined), value);
}

export function formatResults(results: LookupResult[], format: Format, options: { map?: boolean; field?: string; pretty: boolean }): string {
  if (options.field) {
    return results
      .map((r) => {
        const value = pickField(r, options.field!) ?? flatten(r)[options.field!];
        return value === undefined ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);
      })
      .join("\n");
  }
  switch (format) {
    case "json":
      return JSON.stringify(results.length === 1 ? results[0] : results, null, options.pretty ? 2 : 0);
    case "yaml":
      return toYaml(results.length === 1 ? results[0] : results);
    case "csv":
      return toCsv(results);
    case "ndjson":
      return toNdjson(results);
    case "geojson":
      return JSON.stringify(toGeoJson(results), null, options.pretty ? 2 : 0);
    case "kml":
      return toKml(results);
    case "md":
      return toMarkdown(results);
    default:
      return results.map((r) => renderLookup(r, options.map)).join("\n\n");
  }
}

export function formatAny(value: unknown, format: Format, pretty: boolean, human: () => string): string {
  if (format === "json" || format === "ndjson" || format === "geojson") return JSON.stringify(value, null, pretty ? 2 : 0);
  if (format === "yaml") return toYaml(value);
  return human();
}
