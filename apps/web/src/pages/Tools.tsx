import { useMutation } from "@tanstack/react-query";
import { motion } from "motion/react";
import { ArrowRightLeft, Ban, Calculator, Globe2, LoaderCircle, Mail, Network, Plug, Radar, ScrollText, Timer, type LucideIcon } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { NavLink, useParams, useSearchParams } from "react-router-dom";
import { cidrInfo, convertIP } from "@tracker/core/net";
import type { AsnResult, BlocklistResult, DnsResult, EmailAnalysis, PingResult, PortsResult, WhoisResult } from "@tracker/core/types";
import { Btn, Card, Chip, Flag, Input, PageHead, Row } from "../components/ui";
import { api } from "../lib/api";
import { SERVICE_NAMES } from "../lib/services";
import { cn, fmtMs } from "../lib/utils";

const TABS: { id: string; label: string; icon: LucideIcon }[] = [
  { id: "dns", label: "DNS", icon: Globe2 },
  { id: "whois", label: "WHOIS", icon: ScrollText },
  { id: "asn", label: "ASN", icon: Network },
  { id: "blocklist", label: "Blocklist", icon: Ban },
  { id: "cidr", label: "CIDR", icon: Calculator },
  { id: "convert", label: "Convert", icon: ArrowRightLeft },
  { id: "ports", label: "Ports", icon: Plug },
  { id: "ping", label: "Ping", icon: Timer },
  { id: "email", label: "Email", icon: Mail },
];

function Form({ initial, placeholder, onRun, busy, button = "Run" }: { initial: string; placeholder: string; onRun: (value: string) => void; busy: boolean; button?: string }) {
  const [value, setValue] = useState(initial);
  useEffect(() => setValue(initial), [initial]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (value.trim()) onRun(value.trim());
  };
  return (
    <form onSubmit={submit} className="flex flex-wrap gap-2">
      <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder={placeholder} className="min-w-64 flex-1 font-mono" spellCheck={false} />
      <Btn variant="solid" type="submit" disabled={busy} icon={busy ? LoaderCircle : undefined} className={busy ? "[&>svg]:animate-spin" : ""}>{button}</Btn>
    </form>
  );
}

function Err({ error }: { error: unknown }) {
  return error ? <p className="mt-4 rounded-xl border border-bad/40 px-4 py-3 text-sm text-bad">{(error as Error).message}</p> : null;
}

function Dns({ initial }: { initial: string }) {
  const m = useMutation({ mutationFn: (v: string) => api.dns(v) });
  const data: DnsResult | undefined = m.data;
  const groups = data ? [...new Set(data.records.map((r) => r.type))] : [];
  return (
    <>
      <Form initial={initial} placeholder="example.com" busy={m.isPending} onRun={(v) => m.mutate(v)} />
      <Err error={m.error} />
      {data && (
        <Card className="mt-4" title={`${data.host} · ${data.resolver} · ${fmtMs(data.elapsedMs)}`}>
          {groups.length === 0 && <p className="text-sm text-muted">No records found.</p>}
          {groups.map((type) => (
            <div key={type} className="border-b border-line py-3 last:border-0">
              <div className="grid grid-cols-[4rem_1fr] gap-3">
                <Chip className="h-fit w-fit font-mono">{type}</Chip>
                <ul className="space-y-1.5 font-mono text-[13px]">
                  {data.records.filter((r) => r.type === type).map((r, i) => (
                    <li key={i} className="flex flex-wrap gap-x-3 break-all">
                      {r.priority !== undefined && <span className="text-muted">{r.priority}</span>}
                      <span>{r.value}</span>
                      {r.ttl !== undefined && <span className="text-dim">ttl {r.ttl}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </Card>
      )}
    </>
  );
}

function Whois({ initial }: { initial: string }) {
  const m = useMutation({ mutationFn: (v: string) => api.whois(v) });
  const d: WhoisResult | undefined = m.data;
  return (
    <>
      <Form initial={initial} placeholder="8.8.8.8, AS15169 or example.com" busy={m.isPending} onRun={(v) => m.mutate(v)} />
      <Err error={m.error} />
      {d && (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card title={`${d.kind.toUpperCase()} · ${d.query}`}>
            <Row label="Name" value={d.name} />
            <Row label="Handle" value={d.handle} mono />
            <Row label="Type" value={d.type} />
            <Row label="Country" value={d.country ? <span className="inline-flex items-center gap-2"><Flag code={d.country} />{d.country}</span> : undefined} />
            <Row label="Range" value={d.range ? `${d.range.start} – ${d.range.end}` : undefined} mono />
            <Row label="CIDR" value={d.cidrs.join(", ")} mono />
            <Row label="Registrar" value={d.registrar} />
            <Row label="Status" value={d.status.join(", ")} />
            <Row label="DNSSEC" value={d.dnssec === undefined ? undefined : d.dnssec ? "signed" : "unsigned"} />
            <Row label="Nameservers" value={d.nameservers.join(", ")} mono />
          </Card>
          <Card title="Events and contacts">
            {d.events.map((e) => <Row key={e.action + e.date} label={e.action} value={e.date.slice(0, 10)} mono />)}
            {d.entities.filter((e) => e.name || e.email).slice(0, 8).map((e, i) => <Row key={i} label={e.roles[0] ?? "contact"} value={[e.name, e.email].filter(Boolean).join(" · ")} />)}
          </Card>
        </div>
      )}
    </>
  );
}

function Asn({ initial }: { initial: string }) {
  const m = useMutation({ mutationFn: (v: string) => api.asn(v) });
  const d: AsnResult | undefined = m.data;
  return (
    <>
      <Form initial={initial} placeholder="AS15169 or an IP address" busy={m.isPending} onRun={(v) => m.mutate(v)} />
      <Err error={m.error} />
      {d && (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card title={`AS${d.asn}`}>
            <Row label="Holder" value={d.holder} />
            <Row label="Announced" value={d.announced ? "yes" : "no"} />
            <Row label="Block" value={d.block?.name} />
            <Row label="Prefixes" value={`${d.prefixCount} (v4 ${d.prefixes.v4.length} · v6 ${d.prefixes.v6.length})`} mono />
            <Row label="RPKI" value={d.rpki ? `${d.rpki.status} · ${d.rpki.prefix}` : undefined} mono />
            <Row label="Neighbours" value={d.neighbourCounts ? `${d.neighbourCounts.left} up · ${d.neighbourCounts.right} down` : undefined} />
          </Card>
          <Card title="Upstream and downstream">
            <div className="flex flex-wrap gap-1.5">{d.upstreams.slice(0, 16).map((n) => <Chip key={`u${n.asn}`} className="font-mono">↑ AS{n.asn}</Chip>)}</div>
            <div className="mt-3 flex flex-wrap gap-1.5">{d.downstreams.slice(0, 16).map((n) => <Chip key={`d${n.asn}`} className="font-mono">↓ AS{n.asn}</Chip>)}</div>
          </Card>
          <Card className="lg:col-span-2" title="Announced prefixes">
            <div className="flex max-h-60 flex-wrap gap-1.5 overflow-auto">{[...d.prefixes.v4, ...d.prefixes.v6].slice(0, 120).map((p) => <Chip key={p} className="font-mono">{p}</Chip>)}</div>
          </Card>
        </div>
      )}
    </>
  );
}

function Blocklist({ initial }: { initial: string }) {
  const m = useMutation({ mutationFn: (v: string) => api.blocklist(v) });
  const d: BlocklistResult | undefined = m.data;
  return (
    <>
      <Form initial={initial} placeholder="8.8.8.8 or example.com" busy={m.isPending} onRun={(v) => m.mutate(v)} />
      <Err error={m.error} />
      {d && (
        <Card className="mt-4" title={`${d.target} · ${fmtMs(d.elapsedMs)}`}>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <Chip tone={d.listed ? "bad" : "ok"}>{d.listed ? `Listed on ${d.listed}` : "Not listed"}</Chip>
            <Chip>{d.checked} checked</Chip>
            {d.failed > 0 && <Chip tone="warn">{d.failed} unreachable</Chip>}
            {d.feeds.map((f) => <Chip key={f.id} tone="bad">{f.name}</Chip>)}
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {d.entries.map((e) => (
              <div key={e.zone} className={cn("flex items-center justify-between rounded-xl border px-3 py-2 text-sm", e.listed ? "border-bad/50 bg-bad/10 text-bad" : e.error ? "border-dashed border-line text-dim" : "border-line text-muted")}>
                <span className="truncate font-mono text-xs">{e.zone}</span>
                <span className="text-xs">{e.listed ? "listed" : e.error ? "n/a" : "clean"}</span>
              </div>
            ))}
          </div>
        </Card>
      )}
    </>
  );
}

function Cidr({ initial }: { initial: string }) {
  const [value, setValue] = useState(initial || "10.0.0.0/22");
  const r = cidrInfo(value);
  return (
    <>
      <Input value={value} onChange={(e) => setValue(e.target.value)} className="font-mono" placeholder="10.0.0.0/22 or 2001:db8::/48" spellCheck={false} />
      {!r && value && <p className="mt-4 text-sm text-muted">Enter a valid network such as 10.0.0.0/22.</p>}
      {r && (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card title={`${r.network}`}>
            <Row label="Prefix" value={`/${r.prefix}`} mono />
            <Row label="Mask" value={r.mask} mono />
            <Row label="Wildcard" value={r.wildcard} mono />
            <Row label="Broadcast" value={r.broadcast} mono />
            <Row label="First host" value={r.firstHost} mono />
            <Row label="Last host" value={r.lastHost} mono />
            <Row label="Total addresses" value={Number(r.totalAddresses).toLocaleString("en-US")} mono />
            <Row label="Usable hosts" value={Number(r.usableHosts).toLocaleString("en-US")} mono />
            <Row label="Class" value={r.class} />
            <Row label="Scope" value={r.kind} />
          </Card>
          <Card title="Binary">
            <pre className="overflow-x-auto font-mono text-xs leading-7">{`addr  ${r.binary.address}\nmask  ${r.binary.mask}\nnet   ${r.binary.network}`}</pre>
          </Card>
        </div>
      )}
    </>
  );
}

function Convert({ initial }: { initial: string }) {
  const [value, setValue] = useState(initial || "192.168.10.25");
  const r = convertIP(value);
  return (
    <>
      <Input value={value} onChange={(e) => setValue(e.target.value)} className="font-mono" placeholder="192.168.10.25 or 2001:db8::1" spellCheck={false} />
      {!r && value && <p className="mt-4 text-sm text-muted">Enter a valid IPv4 or IPv6 address.</p>}
      {r && (
        <Card className="mt-4" title={`IPv${r.version} · ${r.kind}`}>
          <Row label="Compressed" value={r.compressed} mono copy={r.compressed} />
          <Row label="Expanded" value={r.expanded} mono copy={r.expanded} />
          <Row label="Decimal" value={r.decimal} mono copy={r.decimal} />
          <Row label="Hex" value={r.hex} mono copy={r.hex} />
          <Row label="Octal" value={r.octal} mono />
          <Row label="IPv4-mapped" value={r.ipv4Mapped} mono />
          <Row label="PTR" value={r.ptr} mono copy={r.ptr} />
          <Row label="Binary" value={<span className="break-all font-mono text-[11px]">{r.binary}</span>} />
        </Card>
      )}
    </>
  );
}

function Ports({ initial }: { initial: string }) {
  const [ports, setPorts] = useState("22,80,443,3306,5432,8080");
  const m = useMutation({ mutationFn: (v: string) => api.ports(v, ports) });
  const d: PortsResult | undefined = m.data;
  return (
    <>
      <Form initial={initial} placeholder="example.com" busy={m.isPending} onRun={(v) => m.mutate(v)} />
      <Input value={ports} onChange={(e) => setPorts(e.target.value)} className="mt-2 font-mono" placeholder="22,80,443 or 8000-8010" />
      <Err error={m.error} />
      {d && (
        <Card className="mt-4" title={`${d.target} · ${d.ip} · ${fmtMs(d.elapsedMs)}`} icon={Radar}>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {d.ports.map((p) => (
              <div key={p.port} className={cn("rounded-xl border px-3 py-2.5", p.state === "open" ? "border-ok/50 bg-ok/10" : "border-line text-muted")}>
                <p className="font-mono text-lg">{p.port}</p>
                <p className="text-xs">{p.service ?? SERVICE_NAMES[p.port] ?? "-"} · {p.state}{p.ms !== undefined ? ` · ${fmtMs(p.ms)}` : ""}</p>
              </div>
            ))}
          </div>
        </Card>
      )}
    </>
  );
}

function Ping({ initial }: { initial: string }) {
  const m = useMutation({ mutationFn: (v: string) => api.ping(v, 443) });
  const d: PingResult | undefined = m.data;
  const max = Math.max(1, ...(d?.samples.filter((s): s is number => s !== null) ?? [1]));
  return (
    <>
      <Form initial={initial} placeholder="example.com (TCP connect to port 443)" busy={m.isPending} onRun={(v) => m.mutate(v)} />
      <Err error={m.error} />
      {d && (
        <Card className="mt-4" title={`${d.target} · ${d.ip}:${d.port}`}>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
            {[["Sent", d.sent], ["Received", d.received], ["Loss", `${d.lossPct}%`], ["Avg", fmtMs(d.avgMs)], ["Jitter", fmtMs(d.jitterMs)]].map(([k, v]) => (
              <div key={k as string}><p className="text-xs uppercase tracking-widest text-muted">{k}</p><p className="font-mono text-2xl">{v}</p></div>
            ))}
          </div>
          <div className="mt-6 flex h-24 items-end gap-2">
            {d.samples.map((s, i) => (
              <motion.div key={i} initial={{ height: 0 }} animate={{ height: s === null ? 4 : `${Math.max(8, (s / max) * 100)}%` }} className={cn("flex-1 rounded-t-md", s === null ? "bg-bad" : "bg-fg")} title={s === null ? "lost" : `${s} ms`} />
            ))}
          </div>
        </Card>
      )}
    </>
  );
}

function Email() {
  const [raw, setRaw] = useState("");
  const m = useMutation({ mutationFn: (v: string) => api.email(v) });
  const d: EmailAnalysis | undefined = m.data;
  const tone = d?.verdict === "clean" ? "ok" : d?.verdict === "unknown" ? "neutral" : d?.verdict === "suspicious" ? "warn" : "bad";
  return (
    <>
      <textarea value={raw} onChange={(e) => setRaw(e.target.value)} spellCheck={false} placeholder="Paste the full raw email headers here" className="h-48 w-full resize-y rounded-xl border border-line bg-card p-4 font-mono text-xs outline-none focus:border-fg" />
      <div className="mt-3"><Btn variant="solid" disabled={!raw.trim() || m.isPending} onClick={() => m.mutate(raw)}>Analyze</Btn></div>
      <Err error={m.error} />
      {d && (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card title="Verdict">
            <div className="flex flex-wrap items-center gap-2">
              <Chip tone={tone}>{d.verdict}</Chip>
              {(["spf", "dkim", "dmarc"] as const).map((k) => <Chip key={k} tone={d.auth[k] === "pass" ? "ok" : d.auth[k] ? "bad" : "neutral"}>{k.toUpperCase()} {d.auth[k] ?? "none"}</Chip>)}
              {d.originIp && <Chip className="font-mono">origin {d.originIp}</Chip>}
            </div>
            <ul className="mt-4 space-y-2 text-sm">{d.findings.map((f, i) => <li key={i} className={f.level === "bad" ? "text-bad" : f.level === "warn" ? "text-warn" : "text-muted"}>{f.text}</li>)}</ul>
          </Card>
          <Card title={`Hops · ${d.hops.length}`}>
            <ol className="space-y-3">
              {d.hops.map((h) => (
                <li key={h.index} className="text-sm">
                  <p className="flex items-center gap-2"><span className="font-mono text-xs text-muted">{h.index}</span><Flag code={h.location?.countryCode} /><span className="font-mono text-[13px]">{h.ip ?? h.by ?? "-"}</span>{h.delaySec !== undefined && <span className="text-xs text-muted">+{h.delaySec}s</span>}</p>
                  <p className="ml-6 truncate text-xs text-muted">{[h.location?.city, h.org, h.by].filter(Boolean).join(" · ")}</p>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      )}
    </>
  );
}

export default function Tools() {
  const tab = useParams().tab ?? "dns";
  const [search] = useSearchParams();
  const q = search.get("q") ?? "";
  const body: Record<string, ReactNode> = {
    dns: <Dns key="dns" initial={q} />,
    whois: <Whois key="whois" initial={q} />,
    asn: <Asn key="asn" initial={q} />,
    blocklist: <Blocklist key="bl" initial={q} />,
    cidr: <Cidr key="cidr" initial={q} />,
    convert: <Convert key="conv" initial={q} />,
    ports: <Ports key="ports" initial={q} />,
    ping: <Ping key="ping" initial={q} />,
    email: <Email key="email" />,
  };
  return (
    <div>
      <PageHead title="Toolbox" sub="Focused utilities for DNS, registration data, routing, reputation, subnets and reachability." />
      <div className="mb-6 flex flex-wrap gap-1.5">
        {TABS.map((t) => (
          <NavLink key={t.id} to={`/tools/${t.id}`} className={cn("inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm transition", tab === t.id ? "border-fg bg-fg text-bg" : "border-line text-muted hover:border-line2 hover:text-fg")}>
            <t.icon size={15} strokeWidth={1.9} />
            {t.label}
          </NavLink>
        ))}
      </div>
      {body[tab] ?? body.dns}
    </div>
  );
}
