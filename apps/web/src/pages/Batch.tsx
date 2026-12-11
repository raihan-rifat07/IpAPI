import { ArrowDownUp, Download, Play, Upload } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { toCsv, toGeoJson, toKml, toMarkdown } from "@tracker/core/export";
import type { LookupResult } from "@tracker/core/types";
import { FlatMap } from "../components/FlatMap";
import { Btn, Card, Chip, Flag, PageHead } from "../components/ui";
import { api } from "../lib/api";
import { useStore } from "../lib/store";
import { cn, download, riskTone } from "../lib/utils";

type SortKey = "ip" | "country" | "asn" | "risk";

const parseTargets = (text: string) => [...new Set(text.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean))].slice(0, 500);

export default function Batch() {
  const lang = useStore((s) => s.lang);
  const strategy = useStore((s) => s.strategy);
  const [text, setText] = useState("1.1.1.1\n8.8.8.8\n9.9.9.9\n208.67.222.222\n4.2.2.2\n2606:4700:4700::1111");
  const [results, setResults] = useState<LookupResult[]>([]);
  const [failed, setFailed] = useState<{ query: string; error: string }[]>([]);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "risk", dir: -1 });
  const file = useRef<HTMLInputElement>(null);
  const targets = useMemo(() => parseTargets(text), [text]);

  const run = async () => {
    setResults([]);
    setFailed([]);
    const chunks: string[][] = [];
    for (let i = 0; i < targets.length; i += 8) chunks.push(targets.slice(i, i + 8));
    setProgress({ done: 0, total: targets.length });
    let done = 0;
    for (const chunk of chunks) {
      try {
        const response = await api.batch(chunk, { lang, strategy, intel: false });
        for (const item of response.results) {
          if ("result" in item) setResults((prev) => [...prev, item.result]);
          else setFailed((prev) => [...prev, { query: item.query, error: item.error }]);
        }
      } catch (error) {
        setFailed((prev) => [...prev, ...chunk.map((query) => ({ query, error: (error as Error).message }))]);
      }
      done += chunk.length;
      setProgress({ done, total: targets.length });
    }
    setProgress(null);
  };

  const sorted = useMemo(() => {
    const value = (r: LookupResult) => (sort.key === "ip" ? r.ip : sort.key === "country" ? (r.location.countryCode ?? "") : sort.key === "asn" ? (r.network.asn ?? 0) : r.security.score);
    return [...results].sort((a, b) => (value(a) > value(b) ? 1 : value(a) < value(b) ? -1 : 0) * sort.dir);
  }, [results, sort]);

  const points = results.filter((r) => typeof r.location.latitude === "number").map((r) => ({ lat: r.location.latitude!, lng: r.location.longitude!, muted: true }));
  const head = (key: SortKey, label: string) => (
    <th className="pb-3 pr-4 font-medium">
      <button type="button" onClick={() => setSort((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : 1 }))} className="inline-flex items-center gap-1 uppercase tracking-widest hover:text-fg">
        {label}
        <ArrowDownUp size={11} className={sort.key === key ? "text-fg" : "opacity-40"} />
      </button>
    </th>
  );
  const save = (ext: string, body: string, mime: string) => download(`tracker-batch.${ext}`, body, mime);

  return (
    <div>
      <PageHead title="Batch lookup" sub="Paste a list of addresses or hostnames, or drop a text or CSV file. Results stream in, sortable and exportable." />
      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-2" title="Targets" action={<Chip>{targets.length}</Chip>}>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
            onDragOver={(e) => e.preventDefault()}
            onDrop={async (e) => {
              e.preventDefault();
              const f = e.dataTransfer.files[0];
              if (f) setText(await f.text());
            }}
            className="h-64 w-full resize-none rounded-xl border border-line bg-card p-4 font-mono text-[13px] leading-relaxed outline-none focus:border-fg"
          />
          <input ref={file} type="file" accept=".txt,.csv,.list,text/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) setText(await f.text()); }} />
          <div className="mt-4 flex gap-2">
            <Btn variant="solid" icon={Play} disabled={!targets.length || progress !== null} onClick={run}>Run</Btn>
            <Btn icon={Upload} onClick={() => file.current?.click()}>File</Btn>
          </div>
          {progress && (
            <div className="mt-4">
              <div className="h-1 rounded-full bg-card2"><motion.div className="h-full rounded-full bg-fg" animate={{ width: `${(progress.done / progress.total) * 100}%` }} /></div>
              <p className="mt-2 font-mono text-xs text-muted">{progress.done}/{progress.total}</p>
            </div>
          )}
        </Card>
        <Card className="lg:col-span-3" pad={false} title="Map">
          <div className="p-4">
            <FlatMap points={points} />
          </div>
        </Card>
      </div>

      {(results.length > 0 || failed.length > 0) && (
        <Card className="mt-4 overflow-x-auto" title={`Results · ${results.length}`} action={
          <div className="flex flex-wrap gap-1.5">
            <Btn size="sm" icon={Download} onClick={() => save("csv", toCsv(sorted), "text/csv")}>CSV</Btn>
            <Btn size="sm" icon={Download} onClick={() => save("json", JSON.stringify(sorted, null, 2), "application/json")}>JSON</Btn>
            <Btn size="sm" icon={Download} onClick={() => save("geojson", JSON.stringify(toGeoJson(sorted), null, 2), "application/geo+json")}>GeoJSON</Btn>
            <Btn size="sm" icon={Download} onClick={() => save("kml", toKml(sorted), "application/vnd.google-earth.kml+xml")}>KML</Btn>
            <Btn size="sm" icon={Download} onClick={() => save("md", toMarkdown(sorted), "text/markdown")}>MD</Btn>
          </div>
        }>
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="text-xs text-muted"><tr>{head("ip", "IP")}{head("country", "Location")}{head("asn", "Network")}<th className="pb-3 pr-4 font-medium uppercase tracking-widest">Type</th>{head("risk", "Risk")}</tr></thead>
            <tbody>
              {sorted.map((r) => (
                <tr key={r.ip} className="border-t border-line">
                  <td className="py-2.5 pr-4 font-mono text-[13px]">{r.ip}</td>
                  <td className="pr-4"><span className="flex items-center gap-2"><Flag code={r.location.countryCode} />{[r.location.city, r.location.countryCode].filter(Boolean).join(", ") || "-"}</span></td>
                  <td className="max-w-56 truncate pr-4">{r.network.asn ? <span className="font-mono text-xs text-muted">AS{r.network.asn} </span> : null}{r.network.org ?? "-"}</td>
                  <td className="pr-4 text-muted">{r.network.type ?? "-"}</td>
                  <td className={cn("font-mono", riskTone(r.security.level))}>{r.security.score} <span className="text-xs">{r.security.level}</span></td>
                </tr>
              ))}
              {failed.map((f) => (
                <tr key={f.query} className="border-t border-line text-muted"><td className="py-2.5 pr-4 font-mono text-[13px]">{f.query}</td><td colSpan={4} className="text-bad">{f.error}</td></tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
