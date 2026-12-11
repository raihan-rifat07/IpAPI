import { classifyIP, extractIPs, parseIP, unmapIPv4 } from "../net/ip";
import type { EmailAnalysis, EmailFinding, EmailHop } from "../types";

export function parseHeaders(raw: string): [string, string][] {
  const normalized = raw.replace(/\r\n/g, "\n");
  const blank = normalized.indexOf("\n\n");
  const block = blank >= 0 ? normalized.slice(0, blank) : normalized;
  const headers: [string, string][] = [];
  for (const line of block.split("\n")) {
    if (/^[ \t]/.test(line) && headers.length) {
      headers[headers.length - 1][1] += " " + line.trim();
      continue;
    }
    const colon = line.indexOf(":");
    if (colon > 0) headers.push([line.slice(0, colon).trim(), line.slice(colon + 1).trim()]);
  }
  return headers;
}

function domainOf(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const match = value.match(/@([a-z0-9.-]+\.[a-z]{2,})/i);
  return match?.[1].toLowerCase();
}

function parseReceived(value: string, index: number): EmailHop {
  const semi = value.lastIndexOf(";");
  const body = semi >= 0 ? value.slice(0, semi) : value;
  const timestamp = semi >= 0 ? Date.parse(value.slice(semi + 1).trim()) : NaN;
  const fromClause = body.match(/\bfrom\s+([\s\S]*?)(?=\s+\bby\b|$)/i)?.[1] ?? "";
  const bracketed = fromClause.match(/\[([0-9a-fA-F:.]+)\]/)?.[1];
  const ip = bracketed ?? extractIPs(fromClause)[0];
  return {
    index,
    from: fromClause.match(/^(\S+)/)?.[1],
    by: body.match(/\bby\s+(\S+)/i)?.[1],
    protocol: body.match(/\bwith\s+(\S+)/i)?.[1],
    ip,
    timestamp: Number.isNaN(timestamp) ? undefined : new Date(timestamp).toISOString(),
  };
}

export function analyzeEmail(raw: string): EmailAnalysis {
  const all = parseHeaders(raw);
  const get = (name: string) => all.find(([k]) => k.toLowerCase() === name)?.[1];
  const getAll = (name: string) => all.filter(([k]) => k.toLowerCase() === name).map(([, v]) => v);

  const headers: Record<string, string> = {};
  for (const key of ["from", "to", "subject", "date", "message-id", "return-path", "reply-to", "sender", "x-mailer", "user-agent", "x-originating-ip"]) {
    const value = get(key);
    if (value) headers[key] = value;
  }

  const received = getAll("received").reverse();
  const hops: EmailHop[] = received.map((value, i) => parseReceived(value, i + 1));
  for (let i = 1; i < hops.length; i++) {
    const a = hops[i - 1].timestamp;
    const b = hops[i].timestamp;
    if (a && b) hops[i].delaySec = Math.round((Date.parse(b) - Date.parse(a)) / 1000);
  }

  const authText = getAll("authentication-results").join(" ");
  const pick = (name: string) => authText.match(new RegExp(`\\b${name}=(\\w+)`, "i"))?.[1]?.toLowerCase();
  const spfHeader = get("received-spf")?.match(/^(\w+)/)?.[1]?.toLowerCase();
  const auth = { spf: pick("spf") ?? spfHeader, dkim: pick("dkim"), dmarc: pick("dmarc") };

  const findings: EmailFinding[] = [];
  for (const [name, value] of Object.entries(auth)) {
    if (!value) findings.push({ level: "info", text: `No ${name.toUpperCase()} result found in the headers` });
    else if (value !== "pass") findings.push({ level: name === "dmarc" || value === "fail" ? "bad" : "warn", text: `${name.toUpperCase()} result is ${value}` });
  }

  const fromDomain = domainOf(headers["from"]);
  const returnDomain = domainOf(headers["return-path"]);
  const replyDomain = domainOf(headers["reply-to"]);
  if (fromDomain && returnDomain && fromDomain !== returnDomain && !returnDomain.endsWith(`.${fromDomain}`) && !fromDomain.endsWith(`.${returnDomain}`)) {
    findings.push({ level: "warn", text: `From domain (${fromDomain}) differs from Return-Path domain (${returnDomain})` });
  }
  if (fromDomain && replyDomain && fromDomain !== replyDomain) {
    findings.push({ level: "warn", text: `Reply-To domain (${replyDomain}) differs from From domain (${fromDomain})` });
  }
  for (const hop of hops) {
    if (hop.delaySec !== undefined && hop.delaySec > 3600) findings.push({ level: "warn", text: `Hop ${hop.index} was delayed by ${Math.round(hop.delaySec / 60)} minutes` });
    if (hop.delaySec !== undefined && hop.delaySec < -60) findings.push({ level: "warn", text: `Hop ${hop.index} has a timestamp earlier than the previous hop` });
  }

  const isPublic = (ip: string | undefined) => {
    const p = ip ? parseIP(ip) : null;
    return p ? classifyIP(unmapIPv4(p)) === "public" : false;
  };
  const origin = headers["x-originating-ip"]?.replace(/[[\]]/g, "");
  const originIp = isPublic(origin) ? origin : hops.find((h) => isPublic(h.ip))?.ip;
  if (!originIp) findings.push({ level: "info", text: "No public originating address was found in the Received chain" });

  const bad = findings.filter((f) => f.level === "bad").length;
  const warn = findings.filter((f) => f.level === "warn").length;
  const allPass = auth.spf === "pass" && auth.dkim === "pass" && auth.dmarc === "pass";
  const verdict: EmailAnalysis["verdict"] = bad > 0 || warn >= 2 ? "suspicious" : allPass && warn === 0 ? "clean" : "unknown";
  return { headers, auth, hops, originIp, findings, verdict };
}
