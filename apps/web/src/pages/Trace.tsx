import { Play, Route as RouteIcon, Square, TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import type { TraceHop } from "@tracker/core/types";
import { Globe } from "../components/Globe";
import { SearchBar } from "../components/SearchBar";
import { Btn, Card, Chip, Flag, PageHead } from "../components/ui";
import { openStream } from "../lib/api";
import { cn, fmtMs } from "../lib/utils";

export default function Trace() {
  const navigate = useNavigate();
  const params = useParams();
  const target = params.target ? decodeURIComponent(params.target) : undefined;
  const [hops, setHops] = useState<TraceHop[]>([]);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string>();
  const stop = useRef<() => void>(undefined);

  const start = useCallback((value: string) => {
    stop.current?.();
    setHops([]);
    setError(undefined);
    setRunning(true);
    stop.current = openStream(`/api/ip/${encodeURIComponent(value)}/trace`, {
      hop: (hop) => setHops((prev) => [...prev.filter((h) => h.ttl !== hop.ttl), hop].sort((a, b) => a.ttl - b.ttl)),
      done: () => setRunning(false),
      error: (message) => {
        setError(message);
        setRunning(false);
      },
    });
  }, []);

  useEffect(() => {
    if (target) start(target);
    return () => stop.current?.();
  }, [target, start]);

  const located = useMemo(
    () => hops.filter((h) => typeof h.location?.latitude === "number" && typeof h.location?.longitude === "number"),
    [hops],
  );
  const markers = located.map((h) => ({ lat: h.location!.latitude!, lng: h.location!.longitude!, size: 0.05 }));
  const arcs = located.slice(1).map((h, i) => ({
    from: [located[i].location!.latitude!, located[i].location!.longitude!] as [number, number],
    to: [h.location!.latitude!, h.location!.longitude!] as [number, number],
  }));
  const last = located[located.length - 1];
  const maxRtt = Math.max(1, ...hops.map((h) => h.avgMs ?? 0));

  return (
    <div>
      <PageHead title="Live traceroute" sub="Follow the path packets take to a host. Every hop is geolocated and drawn on the globe as it arrives." />
      <SearchBar initial={target ?? ""} loading={running} onSubmit={(v) => navigate(`/trace/${encodeURIComponent(v)}`)} />
      {error && (
        <Card className="mt-6" icon={TriangleAlert} title="Trace unavailable">
          <p className="text-sm text-muted">{error}</p>
        </Card>
      )}
      {(hops.length > 0 || running) && (
        <div className="mt-6 grid gap-4 lg:grid-cols-5">
          <Card className="lg:col-span-3" index={0} title={`Hops${running ? " · live" : ""}`} icon={RouteIcon} action={running ? <Btn size="sm" icon={Square} onClick={() => { stop.current?.(); setRunning(false); }}>Stop</Btn> : target ? <Btn size="sm" icon={Play} onClick={() => start(target)}>Rerun</Btn> : undefined}>
            <ol className="divide-y divide-line">
              {hops.map((hop) => (
                <li key={hop.ttl} className="grid grid-cols-[2rem_1fr_auto] items-center gap-3 py-2.5 text-sm">
                  <span className="font-mono text-xs text-muted">{hop.ttl}</span>
                  <div className="min-w-0">
                    <p className="truncate font-mono text-[13px]">{hop.ip ?? "* * *"}{hop.host && hop.host !== hop.ip ? <span className="text-muted"> {hop.host}</span> : null}</p>
                    <p className="mt-0.5 flex items-center gap-2 truncate text-xs text-muted">
                      <Flag code={hop.location?.countryCode} />
                      {[hop.location?.city, hop.location?.countryCode].filter(Boolean).join(", ")}
                      {hop.asn ? <Chip className="py-0 text-[10px]">AS{hop.asn}</Chip> : null}
                      <span className="truncate">{hop.org}</span>
                    </p>
                  </div>
                  <div className="w-24 text-right">
                    <span className="font-mono text-xs">{fmtMs(hop.avgMs)}</span>
                    <div className="mt-1 h-0.5 rounded-full bg-card2"><div className={cn("h-full rounded-full bg-fg/70")} style={{ width: `${((hop.avgMs ?? 0) / maxRtt) * 100}%` }} /></div>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
          <Card className="lg:col-span-2" index={1} pad={false}>
            <div className="p-4">
              <Globe markers={markers} arcs={arcs} focus={last ? { lat: last.location!.latitude!, lng: last.location!.longitude! } : undefined} />
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
