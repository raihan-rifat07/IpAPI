import { getConnInfo } from "@hono/node-server/conninfo";
import type { Context } from "hono";
import { normalizeIP } from "@tracker/core";

export type TrustMode = "none" | "any" | "cloudflare";

export function parseTrust(value: string | undefined, fallback: TrustMode): TrustMode {
  const text = value?.trim().toLowerCase();
  if (!text) return fallback;
  if (text === "cloudflare" || text === "cf") return "cloudflare";
  if (/^(1|true|yes|on|any|proxy)$/.test(text)) return "any";
  if (/^(0|false|no|off|none)$/.test(text)) return "none";
  return fallback;
}

export function clientIp(c: Context, trust: TrustMode): string | undefined {
  if (trust !== "none") {
    const header = (name: string) => c.req.header(name)?.trim();
    const forwarded = header("x-forwarded-for")?.split(",")[0]?.trim();
    const candidate = trust === "cloudflare" ? header("cf-connecting-ip") : (header("cf-connecting-ip") ?? header("x-real-ip") ?? forwarded);
    const normalized = candidate ? normalizeIP(candidate) : undefined;
    if (normalized) return normalized;
  }
  try {
    const address = getConnInfo(c).remote.address;
    return address ? (normalizeIP(address) ?? address) : undefined;
  } catch {
    return undefined;
  }
}
