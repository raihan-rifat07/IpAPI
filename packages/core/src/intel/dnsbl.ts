import type { Resolver } from "node:dns/promises";
import { withTimeout } from "../http";
import type { BlocklistEntry } from "../types";

export const IP_ZONES = [
  "zen.spamhaus.org",
  "b.barracudacentral.org",
  "bl.spamcop.net",
  "cbl.abuseat.org",
  "dnsbl.dronebl.org",
  "psbl.surriel.com",
  "bl.mailspike.net",
  "dnsbl-1.uceprotect.net",
  "spam.spamrats.com",
  "dyna.spamrats.com",
  "noptr.spamrats.com",
  "all.s5h.net",
  "ix.dnsbl.manitu.net",
  "bl.score.senderscore.com",
  "dnsbl.spfbl.net",
  "truncate.gbudb.net",
  "db.wpbl.info",
  "black.dnsbl.brukalai.lt",
];

export const IPV6_ZONES = ["zen.spamhaus.org", "dnsbl.spfbl.net"];

export const DOMAIN_ZONES = ["dbl.spamhaus.org", "multi.uribl.com", "multi.surbl.org", "abuse.spfbl.net"];

const BLOCKED_RESPONSE = /^127\.255\.255\.25\d$/;

export async function checkDnsbl(resolver: Resolver, label: string, zones: string[], timeoutMs = 3500): Promise<BlocklistEntry[]> {
  return Promise.all(
    zones.map(async (zone): Promise<BlocklistEntry> => {
      const started = performance.now();
      const ms = () => Math.round(performance.now() - started);
      try {
        const answers = await withTimeout(resolver.resolve4(`${label}.${zone}`), timeoutMs, zone);
        const response = answers[0];
        if (BLOCKED_RESPONSE.test(response) || (zone === "multi.uribl.com" && response === "127.0.0.1")) {
          return { zone, listed: false, error: "query refused for this resolver", ms: ms() };
        }
        return { zone, listed: true, response, ms: ms() };
      } catch (error) {
        const code = (error as { code?: string }).code;
        if (code === "ENOTFOUND" || code === "ENODATA") return { zone, listed: false, ms: ms() };
        return { zone, listed: false, error: code ?? (error instanceof Error ? error.message : String(error)), ms: ms() };
      }
    }),
  );
}
