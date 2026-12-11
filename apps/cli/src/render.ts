import type {
  AsnResult,
  BatchItem,
  BlocklistResult,
  CidrResult,
  CompareResult,
  ConvertResult,
  DnsResult,
  EmailAnalysis,
  FeedStatus,
  LookupResult,
  PingResult,
  PortsResult,
  ProviderStatus,
  TraceHop,
  WhoisResult,
} from "@tracker/core";
import { c } from "./colors";
import { bar, clip, flagEmoji, kv, lines, padEnd, riskColor, rule, table } from "./fmt";
import { renderMap } from "./map";

const clock = (iso: string | undefined, zone?: string): string => {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: zone }).format(new Date(iso));
  } catch {
    return iso.slice(11, 16);
  }
};

const yesNo = (value: boolean | null): string => (value === null ? c.dim("—") : value ? c.red("yes") : c.green("no"));

export function mapBlock(markers: { lat: number; lng: number }[], cols = 72, rows = 16): string {
  return renderMap(cols, rows, markers).map((row) => `  ${row}`).join("\n");
}

export function renderLookup(r: LookupResult, withMap = false): string {
  const { location: l, network: n, security: s } = r;
  const place = [l.city, l.region, l.country].filter(Boolean).join(", ");
  const paint = riskColor(s.level);
  const head = `${flagEmoji(l.countryCode)} ${c.bold(r.ip)}${r.query !== r.ip ? c.dim(`  ← ${r.query}`) : ""}  ${c.dim(`IPv${r.version} · ${r.kind}`)}`;
  const flags = [
    ["vpn", s.vpn],
    ["proxy", s.proxy],
    ["tor", s.tor],
    ["hosting", s.hosting],
    ["abuser", s.abuser],
  ] as const;
  return lines(
    head,
    rule(64),
    kv("Location", place || undefined),
    kv("Precision", l.precision),
    kv("Coords", l.latitude !== undefined && l.longitude !== undefined ? `${l.latitude.toFixed(4)}, ${l.longitude.toFixed(4)}` : undefined),
    kv("Timezone", l.timezone ? `${l.timezone}${l.localTime ? c.dim(`  ${l.localTime}`) : ""}` : undefined),
    kv("Postal", l.postalCode),
    "",
    kv("ASN", n.asn ? `AS${n.asn}` : undefined),
    kv("Org", n.org),
    kv("ISP", n.isp && n.isp !== n.org ? n.isp : undefined),
    kv("Route", n.route),
    kv("Type", n.type),
    kv("Hostname", n.hostname),
    kv("Abuse", n.abuse?.email),
    "",
    `  ${c.dim(padEnd("Risk", 10))}${paint(c.bold(`${s.score}/100 ${s.level}`))}  ${paint(bar(s.score, 100, 14))}`,
    `  ${c.dim(padEnd("Flags", 10))}${flags.map(([k, v]) => `${k} ${yesNo(v)}`).join(c.dim("  ·  "))}`,
    ...s.reasons.slice(0, 6).map((x) => `  ${c.dim(padEnd("", 10))}${c.dim("•")} ${x.text}`),
    s.feeds.length ? kv("Feeds", s.feeds.map((f) => f.name).join(", ")) : undefined,
    s.cloud ? kv("Cloud", [s.cloud.provider, s.cloud.region, s.cloud.service].filter(Boolean).join(" · ")) : undefined,
    r.exposure?.ports.length ? kv("Ports", r.exposure.ports.join(", ")) : undefined,
    r.exposure?.vulns.length ? kv("CVEs", clip(r.exposure.vulns.join(", "), 80)) : undefined,
    r.country ? kv("Country", `${r.country.name}${r.country.capital ? ` · ${r.country.capital}` : ""}${r.country.currency ? ` · ${r.country.currency.code}` : ""}${r.country.callingCodes[0] ? ` · +${r.country.callingCodes[0].replace(/^\+/, "")}` : ""}`) : undefined,
    r.astro?.sunrise ? kv("Sun", `↑ ${clock(r.astro.sunrise, l.timezone)}  ↓ ${clock(r.astro.sunset, l.timezone)}  ${c.dim(r.astro.moonPhase)}`) : undefined,
    "",
    c.dim(`  ${r.sources.join(" · ") || "no sources"} · ${r.elapsedMs} ms${r.cached ? " · cached" : ""}`),
    ...r.notes.map((x) => c.yellow(`  ! ${x}`)),
    withMap && l.latitude !== undefined && l.longitude !== undefined ? `\n${mapBlock([{ lat: l.latitude, lng: l.longitude }])}` : undefined,
  );
}

export function renderCompare(r: CompareResult): string {
  const rows = r.reports.map((p) => [
    p.ok ? c.green("●") : c.red("●"),
    p.name,
    p.ok ? [p.location?.city, p.location?.countryCode].filter(Boolean).join(", ") || c.dim("—") : c.red(clip(p.error ?? "failed", 36)),
    p.network?.asn ? `AS${p.network.asn}` : c.dim("—"),
    c.dim(`${p.ms} ms`),
  ]);
  const k = r.consensus;
  return lines(
    c.bold(r.ip),
    rule(64),
    table(rows, ["", "Provider", "Location", "ASN", "Time"]),
    "",
    kv("Country", k.country ? `${k.country.value} ${c.dim(`${k.country.agree}/${k.country.total}`)}` : undefined),
    kv("City", k.city ? `${k.city.value} ${c.dim(`${k.city.agree}/${k.city.total}`)}` : undefined),
    kv("ASN", k.asn ? `${k.asn.value} ${c.dim(`${k.asn.agree}/${k.asn.total}`)}` : undefined),
    kv("Spread", `${Math.round(k.spreadKm)} km`),
    kv("Agreement", `${Math.round(k.agreement * 100)}%  ${bar(k.agreement, 1, 12)}`),
  );
}

export function renderDns(r: DnsResult): string {
  const rows = r.records.map((x) => [c.cyan(x.type), x.name, clip(x.value, 60), c.dim(x.ttl === undefined ? "" : `${x.ttl}s`)]);
  return lines(c.bold(r.host), rule(64), rows.length ? table(rows, ["Type", "Name", "Value", "TTL"]) : c.dim("  no records"), ...Object.entries(r.errors).map(([k, v]) => c.dim(`  ${k}: ${v}`)), c.dim(`\n  ${r.resolver} · ${r.elapsedMs} ms`));
}

export function renderWhois(r: WhoisResult): string {
  return lines(
    c.bold(r.query) + c.dim(`  ${r.kind} · ${r.source}`),
    rule(64),
    kv("Name", r.name),
    kv("Handle", r.handle),
    kv("Type", r.type),
    kv("Country", r.country),
    kv("Range", r.range ? `${r.range.start} – ${r.range.end}` : undefined),
    kv("CIDR", r.cidrs.slice(0, 6).join(", ") || undefined),
    kv("Registrar", r.registrar),
    kv("Status", r.status.join(", ") || undefined),
    kv("NS", r.nameservers.join(", ") || undefined),
    ...r.events.map((e) => kv(e.action, e.date.slice(0, 10))),
    ...r.entities.slice(0, 6).map((e) => kv(e.roles[0] ?? "entity", [e.name, e.email].filter(Boolean).join(" · "))),
  );
}

export function renderAsn(r: AsnResult): string {
  return lines(
    c.bold(`AS${r.asn}`) + (r.holder ? c.dim(`  ${r.holder}`) : ""),
    rule(64),
    kv("Announced", r.announced === undefined ? undefined : r.announced ? c.green("yes") : c.red("no")),
    kv("Prefixes", `${r.prefixCount} (${r.prefixes.v4.length} v4 · ${r.prefixes.v6.length} v6 shown)`),
    kv("Sample", [...r.prefixes.v4, ...r.prefixes.v6].slice(0, 5).join(", ") || undefined),
    kv("Upstream", r.upstreams.slice(0, 6).map((x) => `AS${x.asn}`).join(", ") || undefined),
    kv("Downstream", r.downstreams.slice(0, 6).map((x) => `AS${x.asn}`).join(", ") || undefined),
    kv("RPKI", r.rpki ? `${r.rpki.status} ${c.dim(r.rpki.prefix)}` : undefined),
  );
}

export function renderBlocklist(r: BlocklistResult): string {
  const hit = r.listed > 0;
  const rows = r.entries.filter((e) => e.listed || e.error).map((e) => [e.listed ? c.red("listed") : c.yellow("error"), e.zone, c.dim(e.response ?? clip(e.error ?? "", 30))]);
  return lines(
    c.bold(r.target) + c.dim(r.ip && r.ip !== r.target ? `  ${r.ip}` : ""),
    rule(64),
    `  ${hit ? c.red(c.bold(`${r.listed} listing${r.listed > 1 ? "s" : ""}`)) : c.green(c.bold("clean"))}  ${c.dim(`${r.checked} checked · ${r.failed} failed · ${r.elapsedMs} ms`)}`,
    rows.length ? "\n" + table(rows) : undefined,
    r.feeds.length ? kv("Feeds", r.feeds.map((f) => f.name).join(", ")) : undefined,
  );
}

export function renderCidr(r: CidrResult): string {
  return lines(
    c.bold(r.network.includes("/") ? r.network : `${r.network}/${r.prefix}`) + c.dim(`  IPv${r.version} · ${r.kind}`),
    rule(64),
    kv("Mask", r.mask),
    kv("Wildcard", r.wildcard),
    kv("Broadcast", r.broadcast),
    kv("First", r.firstHost),
    kv("Last", r.lastHost),
    kv("Addresses", r.totalAddresses),
    kv("Usable", r.usableHosts),
    kv("Class", r.class),
  );
}

export function renderConvert(r: ConvertResult): string {
  return lines(
    c.bold(r.compressed) + c.dim(`  IPv${r.version} · ${r.kind}`),
    rule(64),
    kv("Expanded", r.expanded),
    kv("Decimal", r.decimal),
    kv("Hex", r.hex),
    kv("Octal", r.octal),
    kv("Binary", clip(r.binary, 70)),
    kv("Mapped", r.ipv4Mapped),
    kv("PTR", r.ptr),
  );
}

export function renderPorts(r: PortsResult): string {
  const color = { open: c.green, closed: c.dim, filtered: c.yellow };
  const rows = r.ports.map((p) => [String(p.port), color[p.state](p.state), p.service ?? c.dim("—"), c.dim(p.ms === undefined ? "" : `${p.ms} ms`)]);
  return lines(c.bold(r.target) + c.dim(`  ${r.ip}`), rule(64), table(rows, ["Port", "State", "Service", "Time"]), c.dim(`\n  ${r.ports.filter((p) => p.state === "open").length} open · ${r.elapsedMs} ms`));
}

export function renderPing(r: PingResult): string {
  return lines(
    c.bold(r.target) + c.dim(`  ${r.ip}:${r.port}`),
    rule(64),
    `  ${r.samples.map((s) => (s === null ? c.red("×") : c.green(`${Math.round(s)}ms`))).join(c.dim("  "))}`,
    kv("Sent", `${r.sent} · received ${r.received} · loss ${r.lossPct}%`),
    kv("RTT", r.avgMs === undefined ? undefined : `min ${r.minMs} · avg ${r.avgMs} · max ${r.maxMs} · jitter ${r.jitterMs}`),
  );
}

export function renderHop(h: TraceHop): string {
  const rtts = h.rtts.map((x) => (x === null ? c.dim("   *  ") : padEnd(`${x.toFixed(1)}`, 6))).join(" ");
  const where = [h.location?.city, h.location?.countryCode].filter(Boolean).join(", ");
  return `  ${c.dim(padEnd(String(h.ttl), 3))}${padEnd(h.ip ?? c.dim("*"), 40)}${rtts}  ${c.dim(clip([h.asn ? `AS${h.asn}` : "", where, h.host ?? ""].filter(Boolean).join(" · "), 40))}`;
}

export function renderEmail(r: EmailAnalysis): string {
  const verdict = r.verdict === "clean" ? c.green : r.verdict === "unknown" ? c.dim : c.red;
  return lines(
    c.bold("Email headers") + `  ${verdict(r.verdict)}`,
    rule(64),
    kv("SPF", r.auth.spf),
    kv("DKIM", r.auth.dkim),
    kv("DMARC", r.auth.dmarc),
    kv("Origin", r.originIp),
    "",
    ...r.hops.map((h) => `  ${c.dim(String(h.index).padEnd(3))}${padEnd(h.ip ?? c.dim("—"), 40)}${c.dim(clip([h.asn ? `AS${h.asn}` : "", h.location?.countryCode ?? "", h.org ?? ""].filter(Boolean).join(" · "), 36))}`),
    "",
    ...r.findings.map((f) => `  ${f.level === "bad" ? c.red("✗") : f.level === "warn" ? c.yellow("!") : c.dim("·")} ${f.text}`),
  );
}

export function renderProviders(items: ProviderStatus[]): string {
  const rows = items.map((p) => [p.enabled ? c.green("●") : c.dim("○"), p.name, p.kind, p.keyed ? (p.configured ? c.green("key") : c.yellow("needs key")) : c.dim("free"), String(p.calls), p.failures ? c.red(String(p.failures)) : "0", c.dim(p.avgMs ? `${Math.round(p.avgMs)} ms` : "—")]);
  return table(rows, ["", "Provider", "Kind", "Access", "Calls", "Fail", "Avg"]);
}

export function renderFeeds(items: FeedStatus[]): string {
  const rows = items.map((f) => [f.state === "ready" ? c.green("●") : f.state === "error" ? c.red("●") : c.dim("○"), f.name, f.category, String(f.entries), c.dim(f.updatedAt?.slice(0, 16).replace("T", " ") ?? "—")]);
  return table(rows, ["", "Feed", "Category", "Entries", "Updated"]);
}

export function renderBatch(items: BatchItem[]): string {
  const rows = items.map((item) => {
    if ("error" in item) return [c.red("✗"), item.query, c.red(clip(item.error, 40)), "", ""];
    const r = item.result;
    return [flagEmoji(r.location.countryCode), r.ip, [r.location.city, r.location.country].filter(Boolean).join(", ") || c.dim("—"), r.network.asn ? `AS${r.network.asn}` : c.dim("—"), riskColor(r.security.level)(`${r.security.score} ${r.security.level}`)];
  });
  return table(rows, ["", "IP", "Location", "ASN", "Risk"]);
}
