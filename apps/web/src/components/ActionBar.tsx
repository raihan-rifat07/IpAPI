import { AnimatePresence, motion } from "motion/react";
import { Command, Copy, Download, Eye, FileJson, GitCompareArrows, Link2, RefreshCw, Route, Search, type LucideIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { toCsv, toGeoJson, toKml, toMarkdown, toYaml } from "@tracker/core/export";
import { useStore } from "../lib/store";
import { copyText, cn, download, useT } from "../lib/utils";

function Action({ icon: Icon, label, onClick, disabled, active }: { icon: LucideIcon; label: ReactNode; onClick: () => void; disabled?: boolean; active?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={typeof label === "string" ? label : undefined}
      className={cn("group relative flex size-11 items-center justify-center rounded-full text-muted transition hover:bg-card2 hover:text-fg active:scale-90 disabled:pointer-events-none disabled:opacity-30", active && "bg-card2 text-fg")}
    >
      <Icon size={18} strokeWidth={1.8} />
      <span className="pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-line2 bg-bg px-2.5 py-1 text-[11px] font-medium text-fg opacity-0 transition group-hover:opacity-100">{label}</span>
    </button>
  );
}

const FORMATS = [
  { ext: "json", label: "JSON", mime: "application/json" },
  { ext: "csv", label: "CSV", mime: "text/csv" },
  { ext: "geojson", label: "GeoJSON", mime: "application/geo+json" },
  { ext: "kml", label: "KML", mime: "application/vnd.google-earth.kml+xml" },
  { ext: "md", label: "Markdown", mime: "text/markdown" },
  { ext: "yaml", label: "YAML", mime: "text/yaml" },
] as const;

export function ActionBar() {
  const t = useT();
  const navigate = useNavigate();
  const current = useStore((s) => s.current);
  const addWatch = useStore((s) => s.addWatch);
  const setPalette = useStore((s) => s.setPalette);
  const [menu, setMenu] = useState(false);
  const ip = current?.ip;

  const exportAs = (ext: (typeof FORMATS)[number]["ext"]) => {
    if (!current) return;
    const body = {
      json: () => JSON.stringify(current, null, 2),
      csv: () => toCsv([current]),
      geojson: () => JSON.stringify(toGeoJson([current]), null, 2),
      kml: () => toKml([current]),
      md: () => toMarkdown([current]),
      yaml: () => toYaml(current),
    }[ext]();
    const format = FORMATS.find((f) => f.ext === ext)!;
    download(`tracker-${current.ip.replace(/[:.]/g, "_")}.${ext}`, body, format.mime);
    setMenu(false);
  };

  const done = async (text: string, message: string) => {
    if (await copyText(text)) toast.success(message);
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-3 sm:bottom-6">
      <motion.div
        initial={{ y: 60, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.6, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
        className="glass pointer-events-auto relative flex max-w-full items-center gap-0.5 rounded-full border border-line2 p-1.5 shadow-[0_8px_40px_-12px_rgba(0,0,0,0.7)]"
      >
        <Action icon={Search} label={t("search.go")} onClick={() => window.dispatchEvent(new Event("tracker:focus"))} />
        <span className="mx-1 h-5 w-px bg-line2" />
        <Action icon={Copy} label={t("act.copy")} disabled={!ip} onClick={() => ip && done(ip, `${t("act.copied")} ${ip}`)} />
        <Action icon={FileJson} label={t("act.json")} disabled={!current} onClick={() => current && done(JSON.stringify(current, null, 2), t("act.copied"))} />
        <Action icon={Link2} label={t("act.share")} disabled={!ip} onClick={() => ip && done(`${location.origin}/ip/${encodeURIComponent(ip)}`, t("act.copied"))} />
        <div className="relative">
          <Action icon={Download} label={t("act.export")} disabled={!current} active={menu} onClick={() => setMenu((v) => !v)} />
          <AnimatePresence>
            {menu && (
              <motion.ul
                initial={{ opacity: 0, y: 8, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.95 }}
                className="glass absolute bottom-14 left-1/2 w-40 -translate-x-1/2 rounded-2xl border border-line2 p-1.5"
              >
                {FORMATS.map((f) => (
                  <li key={f.ext}>
                    <button type="button" onClick={() => exportAs(f.ext)} className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm transition hover:bg-card2">
                      {f.label}
                      <span className="font-mono text-[11px] text-muted">.{f.ext}</span>
                    </button>
                  </li>
                ))}
              </motion.ul>
            )}
          </AnimatePresence>
        </div>
        <Action icon={RefreshCw} label={t("act.refresh")} onClick={() => window.dispatchEvent(new Event("tracker:refresh"))} />
        <span className="mx-1 h-5 w-px bg-line2" />
        <Action icon={GitCompareArrows} label={t("act.compare")} disabled={!ip} onClick={() => ip && navigate(`/compare/${encodeURIComponent(ip)}`)} />
        <Action icon={Route} label={t("act.trace")} disabled={!ip} onClick={() => ip && navigate(`/trace/${encodeURIComponent(ip)}`)} />
        <Action
          icon={Eye}
          label={t("act.watch")}
          disabled={!ip}
          onClick={() => {
            if (!ip) return;
            addWatch(ip);
            toast.success(`${ip} added to Watch`);
          }}
        />
        <span className="mx-1 h-5 w-px bg-line2" />
        <Action icon={Command} label={t("act.palette")} onClick={() => setPalette(true)} />
      </motion.div>
    </div>
  );
}
