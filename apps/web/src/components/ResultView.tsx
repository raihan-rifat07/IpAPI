import { motion } from "motion/react";
import {
  Binary,
  ScanSearch,
  Bug,
  Check,
  Clock,
  EyeOff,
  Globe2,
  Info,
  KeyRound,
  Landmark,
  MapPin,
  Moon,
  Network,
  Radar,
  Server,
  ShieldCheck,
  Smartphone,
  Sunrise,
  Sunset,
  Waypoints,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { mapLinks } from "@tracker/core/net";
import type { LookupResult, SecurityFlags } from "@tracker/core/types";
import { SERVICE_NAMES } from "../lib/services";
import { useStore } from "../lib/store";
import { cn, fmtDuration, fmtMs, riskTone, useNow, useT, zoneTime } from "../lib/utils";
import { FlatMap } from "./FlatMap";
import { Globe } from "./Globe";
import { RiskRing } from "./RiskRing";
import { Card, Chip, CopyBtn, Flag, Row, Segmented } from "./ui";
import type { Key } from "../lib/i18n";

type FlagKey = "vpn" | "proxy" | "tor" | "hosting" | "abuser" | "crawler" | "mobile";

const FLAGS: { key: FlagKey; icon: LucideIcon; risky: boolean }[] = [
  { key: "vpn", icon: KeyRound, risky: true },
  { key: "proxy", icon: Waypoints, risky: true },
  { key: "tor", icon: EyeOff, risky: true },
  { key: "abuser", icon: Bug, risky: true },
  { key: "hosting", icon: Server, risky: false },
  { key: "crawler", icon: ScanSearch, risky: false },
  { key: "mobile", icon: Smartphone, risky: false },
];

function FlagTile({ flag, value, label }: { flag: (typeof FLAGS)[number]; value: boolean | null; label: string }) {
  const Icon = flag.icon;
  const hot = value === true;
  return (
    <div
      className={cn(
        "flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm transition",
        hot ? (flag.risky ? "border-bad/50 bg-bad/10 text-bad" : "border-fg/40 bg-card2") : value === false ? "border-line text-muted" : "border-dashed border-line text-dim",
      )}
    >
      <Icon size={15} strokeWidth={1.8} />
      <span className="flex-1">{label}</span>
      {hot ? <span className="size-1.5 rounded-full bg-current" /> : value === false ? <Check size={13} /> : <span className="text-xs">?</span>}
    </div>
  );
}

function bbox(lat: number, lng: number, precision: string): string {
  const d = precision === "city" ? 0.04 : precision === "region" ? 0.5 : 5;
  return `${lng - d},${lat - d * 0.6},${lng + d},${lat + d * 0.6}`;
}

export function ResultView({ result }: { result: LookupResult }) {
  const t = useT();
  const now = useNow(1000);
  const theme = useStore((s) => s.theme);
  const [view, setView] = useState<"globe" | "map" | "street">("globe");
  const { location: loc, network: net, security: sec, exposure, country, astro } = result;
  const point = typeof loc.latitude === "number" && typeof loc.longitude === "number" ? { lat: loc.latitude, lng: loc.longitude } : undefined;
  const place = [loc.city, loc.region, loc.country].filter(Boolean).join(", ");
  const links = point ? mapLinks({ latitude: point.lat, longitude: point.lng }) : undefined;
  const sunrise = astro?.sunrise ? zoneTime(loc.timezone, Date.parse(astro.sunrise), false) : undefined;
  const sunset = astro?.sunset ? zoneTime(loc.timezone, Date.parse(astro.sunset), false) : undefined;
  const dayProgress = astro?.sunrise && astro.sunset ? Math.min(1, Math.max(0, (now - Date.parse(astro.sunrise)) / (Date.parse(astro.sunset) - Date.parse(astro.sunrise)))) : 0;
  const date = loc.timezone
    ? new Intl.DateTimeFormat("en-GB", { timeZone: loc.timezone, weekday: "long", day: "numeric", month: "long" }).format(now)
    : undefined;
  const flagsValue = (key: FlagKey) => sec[key as keyof SecurityFlags] as boolean | null;
  const level = t(`risk.${sec.level}` as Key);
  const maxMs = Math.max(1, ...result.providers.map((p) => p.ms));

  return (
    <div className="grid gap-4 lg:grid-cols-6 [&>*]:min-w-0">
      <Card className="lg:col-span-6" index={0}>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-4">
          <div className="order-1 shrink-0">{loc.countryCode ? <Flag code={loc.countryCode} square size={64} className="rounded-2xl shadow-lg" /> : <Globe2 size={52} strokeWidth={1.2} className="text-dim" />}</div>
          <div className="order-3 min-w-0 basis-full sm:order-2 sm:basis-0 sm:flex-1">
            <div className="flex items-center gap-1">
              <h2 className="truncate font-mono text-2xl font-semibold tracking-tight sm:text-4xl">{result.ip}</h2>
              <CopyBtn text={result.ip} />
            </div>
            <p className="mt-1 truncate text-[15px] text-muted">
              {[net.hostname, place].filter(Boolean).join("  ·  ") || result.query}
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <Chip tone="solid">IPv{result.version}</Chip>
              {result.kind !== "public" && <Chip tone="warn">{result.kind}</Chip>}
              {net.type && net.type !== "unknown" && <Chip>{net.type}</Chip>}
              {net.asn && <Chip>AS{net.asn}</Chip>}
              <Chip>{t("f.precision")}: {loc.precision}</Chip>
              {result.cached && <Chip>cached</Chip>}
              <Chip>{fmtMs(result.elapsedMs)}</Chip>
              {result.resolved && <Chip>{result.resolved.host}</Chip>}
            </div>
          </div>
          <div className="order-2 ml-auto flex items-center gap-4 sm:order-3 sm:ml-0">
            <RiskRing score={sec.score} level={sec.level} label={t("risk")} />
            <div className="hidden sm:block">
              <p className={cn("text-xl font-semibold", riskTone(sec.level))}>{level}</p>
              <p className="max-w-40 text-xs text-muted">{sec.reasons[0]?.text ?? "No risk signals"}</p>
            </div>
          </div>
        </div>
      </Card>

      {result.notes.length > 0 && (
        <div className="space-y-2 lg:col-span-6">
          {result.notes.map((note) => (
            <motion.p key={note} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-start gap-2.5 rounded-xl border border-line bg-card px-4 py-3 text-sm text-muted">
              <Info size={16} className="mt-0.5 shrink-0" />
              {note}
            </motion.p>
          ))}
        </div>
      )}

      {point && (
        <Card
          className="overflow-hidden lg:col-span-4"
          index={1}
          pad={false}
          title={place || t("sec.location")}
          icon={MapPin}
          action={
            <Segmented
              id="mapview"
              value={view}
              onChange={setView}
              options={[
                { value: "globe", label: t("view.globe") },
                { value: "map", label: t("view.map") },
                { value: "street", label: t("view.street") },
              ]}
            />
          }
        >
          <div className="relative mt-3 min-h-[320px]">
            {view === "globe" && (
              <div className="mx-auto max-w-[520px] pb-2">
                <Globe markers={[{ lat: point.lat, lng: point.lng, size: 0.09 }]} focus={point} />
              </div>
            )}
            {view === "map" && (
              <div className="px-4 pb-6 pt-4">
                <FlatMap points={[{ ...point, label: result.ip }]} centerLng={point.lng} />
              </div>
            )}
            {view === "street" && (
              <iframe
                title="Street map"
                loading="lazy"
                className={cn("h-[420px] w-full border-0", theme !== "light" && "street-dark")}
                src={`https://www.openstreetmap.org/export/embed.html?bbox=${bbox(point.lat, point.lng, loc.precision)}&layer=mapnik&marker=${point.lat},${point.lng}`}
              />
            )}
            <div className="pointer-events-none absolute inset-x-4 bottom-3 flex flex-wrap items-end justify-between gap-2">
              <span className="pointer-events-auto rounded-full border border-line2 bg-bg/80 px-3 py-1 font-mono text-xs backdrop-blur">
                {point.lat.toFixed(4)}, {point.lng.toFixed(4)}
              </span>
              {links && (
                <span className="pointer-events-auto flex gap-1.5">
                  {(["google", "openstreetmap", "apple"] as const).map((k) => (
                    <a key={k} href={links[k]} target="_blank" rel="noreferrer" className="rounded-full border border-line2 bg-bg/80 px-3 py-1 text-xs capitalize backdrop-blur transition hover:bg-card2">
                      {k === "openstreetmap" ? "OSM" : k}
                    </a>
                  ))}
                </span>
              )}
            </div>
          </div>
        </Card>
      )}

      <Card className={point ? "lg:col-span-2" : "lg:col-span-3"} index={2} title={t("sec.location")} icon={MapPin}>
        <Row label={t("f.city")} value={loc.city} />
        <Row label={t("f.region")} value={loc.region} />
        <Row label={t("f.postal")} value={loc.postalCode} mono />
        <Row label={t("f.country")} value={loc.country ? `${loc.country} (${loc.countryCode})` : undefined} />
        <Row label={t("f.continent")} value={loc.continent} />
        <Row label={t("f.coords")} value={point ? `${point.lat.toFixed(4)}, ${point.lng.toFixed(4)}` : undefined} mono copy={point ? `${point.lat},${point.lng}` : undefined} />
        <Row label={t("f.timezone")} value={loc.timezone} mono />
        <Row label={t("f.offset")} value={loc.utcOffsetMinutes !== undefined ? `UTC${loc.utcOffsetMinutes < 0 ? "-" : "+"}${String(Math.floor(Math.abs(loc.utcOffsetMinutes) / 60)).padStart(2, "0")}:${String(Math.abs(loc.utcOffsetMinutes) % 60).padStart(2, "0")}` : undefined} mono />
      </Card>

      <Card className="lg:col-span-3" index={3} title={t("sec.network")} icon={Network}>
        <Row label="ASN" value={net.asn ? `AS${net.asn}` : undefined} mono copy={net.asn ? `AS${net.asn}` : undefined} />
        <Row label={t("f.org")} value={net.org} />
        <Row label={t("f.isp")} value={net.isp && net.isp !== net.org ? net.isp : undefined} />
        <Row label={t("f.route")} value={net.route} mono copy={net.route} />
        <Row label="RIR" value={net.rir?.toUpperCase()} />
        <Row label={t("f.type")} value={net.type} />
        <Row label={t("f.hostname")} value={net.hostname} mono copy={net.hostname} />
        <Row label={t("f.domain")} value={net.domain} mono />
        <Row label={t("f.abuse")} value={net.abuse?.email} mono copy={net.abuse?.email} />
      </Card>

      <Card className="lg:col-span-3" index={4} title={t("sec.security")} icon={ShieldCheck}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
          {FLAGS.map((f) => (
            <FlagTile key={f.key} flag={f} value={flagsValue(f.key)} label={t(`flag.${f.key}` as Key)} />
          ))}
        </div>
        {sec.provider && <p className="mt-3 text-sm text-muted">VPN: {sec.provider}</p>}
        {sec.cloud && <p className="mt-3 text-sm text-muted">Cloud: {[sec.cloud.provider, sec.cloud.region, sec.cloud.service].filter(Boolean).join(" · ")}</p>}
        {sec.abuseConfidence !== undefined && <p className="mt-3 text-sm text-muted">AbuseIPDB: {sec.abuseConfidence}% {sec.abuseReports ? `(${sec.abuseReports} reports)` : ""}</p>}
        {sec.reasons.length > 0 && (
          <ul className="mt-4 space-y-1.5 border-t border-line pt-3">
            {sec.reasons.map((r) => (
              <li key={r.code} className="flex items-baseline justify-between gap-3 text-sm">
                <span>{r.text}</span>
                <span className="font-mono text-xs text-muted">+{r.weight}</span>
              </li>
            ))}
          </ul>
        )}
        {sec.feeds.length > 0 && (
          <div className="mt-4 border-t border-line pt-3">
            <p className="mb-2 text-xs uppercase tracking-widest text-muted">{t("feeds")}</p>
            <div className="flex flex-wrap gap-1.5">
              {sec.feeds.map((f) => (
                <Chip key={f.id} tone={f.category === "attacker" || f.category === "malware" ? "bad" : "warn"}>{f.name}</Chip>
              ))}
            </div>
          </div>
        )}
      </Card>

      {exposure && (exposure.ports.length > 0 || exposure.tags.length > 0 || exposure.vulns.length > 0) && (
        <Card className="lg:col-span-3" index={5} title={t("sec.exposure")} icon={Radar}>
          {exposure.ports.length > 0 && (
            <>
              <p className="mb-2 text-xs uppercase tracking-widest text-muted">{t("ports")}</p>
              <div className="flex flex-wrap gap-1.5">
                {exposure.ports.map((p) => (
                  <Chip key={p} className="font-mono">
                    {p}
                    {SERVICE_NAMES[p] && <span className="text-dim">{SERVICE_NAMES[p]}</span>}
                  </Chip>
                ))}
              </div>
            </>
          )}
          {exposure.tags.length > 0 && (
            <>
              <p className="mb-2 mt-4 text-xs uppercase tracking-widest text-muted">{t("tags")}</p>
              <div className="flex flex-wrap gap-1.5">{exposure.tags.map((x) => <Chip key={x}>{x}</Chip>)}</div>
            </>
          )}
          {exposure.vulns.length > 0 && (
            <>
              <p className="mb-2 mt-4 text-xs uppercase tracking-widest text-muted">{t("vulns")} ({exposure.vulns.length})</p>
              <div className="flex flex-wrap gap-1.5">
                {exposure.vulns.slice(0, 18).map((v) => (
                  <a key={v} href={`https://nvd.nist.gov/vuln/detail/${v}`} target="_blank" rel="noreferrer">
                    <Chip tone="bad" className="font-mono">{v}</Chip>
                  </a>
                ))}
              </div>
            </>
          )}
          {exposure.hostnames.length > 0 && <p className="mt-4 truncate font-mono text-xs text-muted">{exposure.hostnames.slice(0, 4).join(" · ")}</p>}
        </Card>
      )}

      {country && (
        <Card className="lg:col-span-3" index={6} title={t("sec.country")} icon={Landmark}>
          <div className="mb-3 flex items-center gap-3">
            <Flag code={country.code} size={32} className="shadow" />
            <div>
              <p className="font-medium">{country.name}</p>
              {country.native && country.native !== country.name && <p className="text-sm text-muted">{country.native}</p>}
            </div>
          </div>
          <Row label={t("f.capital")} value={country.capital} />
          <Row label={t("f.continent")} value={country.continent} />
          <Row label={t("f.currency")} value={country.currency ? `${country.currency.name} (${country.currency.symbol})` : undefined} />
          <Row label={t("f.languages")} value={country.languages.slice(0, 3).map((l) => l.name).join(", ")} />
          <Row label={t("f.calling")} value={country.callingCodes[0] ? `+${country.callingCodes[0].replace(/^\+/, "")}` : undefined} mono />
        </Card>
      )}

      {loc.timezone && (
        <Card className="lg:col-span-3" index={7} title={t("sec.time")} icon={Clock}>
          <p className="font-mono text-5xl font-semibold tabular-nums tracking-tight">{zoneTime(loc.timezone, now)}</p>
          <p className="mt-1 text-sm text-muted">{date} · {loc.timezone}</p>
          {astro && (
            <div className="mt-5">
              <div className="relative h-1.5 rounded-full bg-card2">
                <motion.div className="absolute inset-y-0 left-0 rounded-full bg-fg" initial={{ width: 0 }} animate={{ width: `${dayProgress * 100}%` }} transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }} />
              </div>
              <div className="mt-3 flex justify-between text-sm">
                <span className="flex items-center gap-1.5 text-muted"><Sunrise size={15} />{t("sunrise")} <b className="font-mono font-medium text-fg">{sunrise ?? "-"}</b></span>
                <span className="flex items-center gap-1.5 text-muted"><Sunset size={15} />{t("sunset")} <b className="font-mono font-medium text-fg">{sunset ?? "-"}</b></span>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-sm text-muted">
                <span className="flex items-center gap-1.5"><Moon size={15} />{t("moon")}: {astro.moonPhase}</span>
                <span className="font-mono">{astro.moonIllumination}%{astro.dayLengthMinutes ? ` · ${fmtDuration(astro.dayLengthMinutes)}` : ""}</span>
              </div>
            </div>
          )}
        </Card>
      )}

      <Card className="lg:col-span-3" index={8} title={t("sec.providers")} icon={Binary}>
        <ul className="space-y-3">
          {result.providers.map((p) => (
            <li key={p.id} className="text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2">
                  <span className={cn("size-1.5 rounded-full", p.ok ? "bg-ok" : "bg-bad")} />
                  {p.name}
                </span>
                <span className="font-mono text-xs text-muted">{p.ok ? fmtMs(p.ms) : p.error}</span>
              </div>
              {p.ok && <div className="mt-1.5 h-0.5 rounded-full bg-card2"><motion.div className="h-full rounded-full bg-fg/70" initial={{ width: 0 }} animate={{ width: `${Math.max(4, (p.ms / maxMs) * 100)}%` }} transition={{ duration: 0.8 }} /></div>}
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-muted">{result.sources.join(" + ")}</p>
      </Card>

      <Card className="lg:col-span-6" index={9} title={t("sec.raw")} icon={Binary} action={<CopyBtn text={JSON.stringify(result, null, 2)} />}>
        <details>
          <summary className="cursor-pointer text-sm text-muted hover:text-fg">{result.ip}.json</summary>
          <pre className="mt-3 max-h-96 overflow-auto rounded-xl bg-card p-4 font-mono text-xs leading-relaxed">{JSON.stringify(result, null, 2)}</pre>
        </details>
      </Card>
    </div>
  );
}
