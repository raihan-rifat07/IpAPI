import type { ExposureInfo, FeedHit, RiskLevel, RiskReason, SecurityFlags } from "../types";

export interface RiskInput {
  flags: SecurityFlags;
  feeds: FeedHit[];
  cdn?: boolean;
  abuseConfidence?: number;
  virustotalMalicious?: number;
  exposure?: ExposureInfo;
  dnsblListed?: number;
}

export function assessRisk(input: RiskInput): { score: number; level: RiskLevel; reasons: RiskReason[] } {
  const reasons: RiskReason[] = [];
  const add = (code: string, text: string, weight: number) => reasons.push({ code, text, weight });
  const { flags } = input;
  if (flags.tor) add("tor", "Tor exit node", 45);
  if (flags.proxy) add("proxy", "Open or anonymising proxy", 32);
  if (flags.vpn) add("vpn", flags.provider ? `VPN service (${flags.provider})` : "VPN service", 28);
  if (flags.abuser) add("abuser", "Reported for abusive activity", 30);
  if (flags.hosting) add("hosting", input.cdn ? "CDN or cloud edge network" : "Hosting or datacenter network", input.cdn ? 3 : 10);
  if (flags.crawler) add("crawler", "Known automated crawler", 4);

  let feedWeight = 0;
  for (const hit of input.feeds) {
    if (hit.category === "tor" || hit.category === "vpn" || hit.category === "datacenter") continue;
    const weight = hit.category === "malware" ? 30 : hit.category === "spam" ? 14 : 22;
    if (feedWeight + weight > 70) continue;
    feedWeight += weight;
    add(`feed:${hit.id}`, `Listed on ${hit.name}`, weight);
  }

  const abuse = input.abuseConfidence;
  if (abuse !== undefined) {
    if (abuse >= 75) add("abuseipdb", `AbuseIPDB confidence ${abuse}%`, 40);
    else if (abuse >= 25) add("abuseipdb", `AbuseIPDB confidence ${abuse}%`, 20);
    else if (abuse > 0) add("abuseipdb", `AbuseIPDB confidence ${abuse}%`, 5);
  }

  const malicious = input.virustotalMalicious;
  if (malicious !== undefined) {
    if (malicious >= 5) add("virustotal", `${malicious} VirusTotal engines flag this address`, 35);
    else if (malicious >= 1) add("virustotal", `${malicious} VirusTotal engine flags this address`, 15);
  }

  const vulns = input.exposure?.vulns.length ?? 0;
  if (vulns > 0) add("vulns", `${vulns} known vulnerabilities on exposed services`, Math.min(20, vulns * 4));

  if (input.dnsblListed) add("dnsbl", `Listed on ${input.dnsblListed} DNS blocklists`, Math.min(30, input.dnsblListed * 10));

  const score = Math.min(100, reasons.reduce((sum, r) => sum + r.weight, 0));
  const level: RiskLevel = score < 15 ? "low" : score < 40 ? "moderate" : score < 70 ? "elevated" : "high";
  return { score, level, reasons: reasons.sort((a, b) => b.weight - a.weight) };
}
