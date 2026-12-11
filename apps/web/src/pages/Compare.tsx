import { useQuery } from "@tanstack/react-query";
import { Binary, CircleCheck, CircleX, Ruler } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { FlatMap } from "../components/FlatMap";
import { SearchBar } from "../components/SearchBar";
import { Card, Chip, Flag, PageHead, Skeleton } from "../components/ui";
import { api } from "../lib/api";
import { useStore } from "../lib/store";
import { fmtDistance, fmtMs } from "../lib/utils";

export default function Compare() {
  const navigate = useNavigate();
  const target = useParams().target ? decodeURIComponent(useParams().target!) : undefined;
  const lang = useStore((s) => s.lang);
  const units = useStore((s) => s.units);
  const query = useQuery({ queryKey: ["compare", target, lang], queryFn: () => api.compare(target!, lang), enabled: Boolean(target) });
  const data = query.data;
  const ok = data?.reports.filter((r) => r.ok) ?? [];
  const points = ok
    .filter((r) => typeof r.location?.latitude === "number" && typeof r.location?.longitude === "number")
    .map((r) => ({ lat: r.location!.latitude!, lng: r.location!.longitude!, label: r.id, muted: r.id !== "local" }));
  const centroid = data?.consensus.centroid;
  const ids = ok.filter((r) => data?.distancesKm[r.id]).map((r) => r.id);

  return (
    <div>
      <PageHead title="Compare providers" sub="Query every source at once. See where they agree, how far apart their coordinates fall, and which one to trust." />
      <SearchBar initial={target ?? ""} loading={query.isFetching} onSubmit={(v) => navigate(`/compare/${encodeURIComponent(v)}`)} />
      {query.isError && <p className="mt-6 rounded-xl border border-bad/40 px-4 py-3 text-sm text-bad">{(query.error as Error).message}</p>}
      {query.isLoading && <Skeleton className="mt-6 h-96" />}
      {data && (
        <div className="mt-6 grid gap-4 lg:grid-cols-6">
          <Card className="lg:col-span-6" index={0}>
            <div className="flex flex-wrap items-center gap-8">
              <div>
                <p className="text-xs uppercase tracking-widest text-muted">IP</p>
                <p className="font-mono text-2xl font-semibold">{data.ip}</p>
              </div>
              {data.consensus.country && (
                <div>
                  <p className="text-xs uppercase tracking-widest text-muted">Country</p>
                  <p className="flex items-center gap-2 text-2xl font-semibold"><Flag code={data.consensus.country.value} />{data.consensus.country.value}<span className="text-sm font-normal text-muted">{data.consensus.country.agree}/{data.consensus.country.total}</span></p>
                </div>
              )}
              {data.consensus.city && (
                <div>
                  <p className="text-xs uppercase tracking-widest text-muted">City</p>
                  <p className="text-2xl font-semibold">{data.consensus.city.value}<span className="ml-2 text-sm font-normal text-muted">{data.consensus.city.agree}/{data.consensus.city.total}</span></p>
                </div>
              )}
              <div>
                <p className="text-xs uppercase tracking-widest text-muted">Spread</p>
                <p className="text-2xl font-semibold">{fmtDistance(data.consensus.spreadKm, units)}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-widest text-muted">Agreement</p>
                <p className="text-2xl font-semibold">{Math.round(data.consensus.agreement * 100)}%</p>
              </div>
            </div>
          </Card>

          {points.length > 0 && (
            <Card className="lg:col-span-6" index={1} pad={false}>
              <div className="p-4">
                <FlatMap points={centroid ? [...points, { lat: centroid.latitude, lng: centroid.longitude, label: "centroid" }] : points} centerLng={centroid?.longitude} />
              </div>
            </Card>
          )}

          <Card className="overflow-x-auto lg:col-span-6" index={2} title="Providers" icon={Binary}>
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="text-xs uppercase tracking-widest text-muted">
                <tr>{["Source", "City", "Region", "Country", "Coordinates", "ASN", "Organization", "Time"].map((h) => <th key={h} className="pb-3 pr-4 font-medium">{h}</th>)}</tr>
              </thead>
              <tbody>
                {data.reports.map((r) => (
                  <tr key={r.id} className="border-t border-line">
                    <td className="py-2.5 pr-4"><span className="flex items-center gap-2">{r.ok ? <CircleCheck size={14} className="text-ok" /> : <CircleX size={14} className="text-bad" />}{r.name}</span></td>
                    {r.ok ? (
                      <>
                        <td className="pr-4">{r.location?.city ?? "-"}</td>
                        <td className="pr-4">{r.location?.region ?? "-"}</td>
                        <td className="pr-4"><span className="flex items-center gap-2"><Flag code={r.location?.countryCode} />{r.location?.countryCode ?? "-"}</span></td>
                        <td className="pr-4 font-mono text-xs">{typeof r.location?.latitude === "number" ? `${r.location.latitude.toFixed(3)}, ${r.location.longitude?.toFixed(3)}` : "-"}</td>
                        <td className="pr-4 font-mono text-xs">{r.network?.asn ? `AS${r.network.asn}` : "-"}</td>
                        <td className="max-w-48 truncate pr-4">{r.network?.org ?? "-"}</td>
                        <td className="font-mono text-xs text-muted">{fmtMs(r.ms)}</td>
                      </>
                    ) : (
                      <td colSpan={7} className="text-muted">{r.error}</td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          {ids.length > 1 && (
            <Card className="overflow-x-auto lg:col-span-6" index={3} title="Pairwise distance" icon={Ruler}>
              <table className="text-sm">
                <thead>
                  <tr><th />{ids.map((id) => <th key={id} className="px-3 pb-2 text-xs font-medium text-muted">{id}</th>)}</tr>
                </thead>
                <tbody>
                  {ids.map((a) => (
                    <tr key={a}>
                      <th className="pr-3 text-left text-xs font-medium text-muted">{a}</th>
                      {ids.map((b) => (
                        <td key={b} className="px-1 py-1">
                          {a === b ? <span className="block px-3 py-1.5 text-dim">·</span> : <Chip className="font-mono">{fmtDistance(data.distancesKm[a][b] ?? 0, units)}</Chip>}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
