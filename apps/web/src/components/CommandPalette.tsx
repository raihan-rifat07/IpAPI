import { Command } from "cmdk";
import { AnimatePresence, motion } from "motion/react";
import { Braces, Compass, CornerDownLeft, Download, Eye, GitCompareArrows, Globe2, History, Languages, Layers, Moon, Route, Search, Sun, Wrench, type LucideIcon } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { toCsv, toGeoJson, toKml } from "@tracker/core/export";
import { LANGS, type Lang } from "../lib/i18n";
import { useStore } from "../lib/store";
import { copyText, download, looksLikeTarget, useT } from "../lib/utils";

function Item({ icon: Icon, children, onSelect, value, hint }: { icon: LucideIcon; children: ReactNode; onSelect: () => void; value: string; hint?: string }) {
  return (
    <Command.Item value={value} onSelect={onSelect} className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm">
      <Icon size={16} strokeWidth={1.8} className="text-muted" />
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {hint && <span className="font-mono text-[11px] text-muted">{hint}</span>}
    </Command.Item>
  );
}

export function CommandPalette() {
  const t = useT();
  const navigate = useNavigate();
  const open = useStore((s) => s.paletteOpen);
  const setOpen = useStore((s) => s.setPalette);
  const history = useStore((s) => s.history);
  const current = useStore((s) => s.current);
  const setLang = useStore((s) => s.setLang);
  const setTheme = useStore((s) => s.setTheme);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const on = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(!useStore.getState().paletteOpen);
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [setOpen]);

  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  const go = (path: string) => {
    setOpen(false);
    navigate(path);
  };
  const run = (fn: () => void) => {
    setOpen(false);
    fn();
  };
  const target = query.trim();
  const enc = encodeURIComponent(target);

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[14vh]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={() => setOpen(false)}>
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.97 }}
            transition={{ duration: 0.18 }}
            className="glass relative w-full max-w-xl overflow-hidden rounded-2xl border border-line2 shadow-2xl"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <Command label="Command palette" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
              <div className="flex items-center gap-3 border-b border-line px-4">
                <Search size={17} className="text-muted" />
                <Command.Input autoFocus value={query} onValueChange={setQuery} placeholder={t("search.placeholder")} className="h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-dim" />
                <span className="font-mono text-[11px] text-muted">esc</span>
              </div>
              <Command.List className="max-h-[52vh] overflow-y-auto p-2">
                <Command.Empty className="px-3 py-8 text-center text-sm text-muted">{t("state.empty")}</Command.Empty>
                {looksLikeTarget(target) && (
                  <Command.Group heading="Target">
                    <Item icon={Compass} value={`lookup ${target}`} onSelect={() => go(`/ip/${enc}`)} hint="↵">Lookup {target}</Item>
                    <Item icon={GitCompareArrows} value={`compare ${target}`} onSelect={() => go(`/compare/${enc}`)}>Compare {target}</Item>
                    <Item icon={Route} value={`trace ${target}`} onSelect={() => go(`/trace/${enc}`)}>Trace {target}</Item>
                    <Item icon={Wrench} value={`whois ${target}`} onSelect={() => go(`/tools/whois?q=${enc}`)}>WHOIS {target}</Item>
                  </Command.Group>
                )}
                <Command.Group heading="Go to">
                  <Item icon={Compass} value="explorer" onSelect={() => go("/")}>{t("nav.explorer")}</Item>
                  <Item icon={GitCompareArrows} value="compare" onSelect={() => go("/compare")}>{t("nav.compare")}</Item>
                  <Item icon={Route} value="trace" onSelect={() => go("/trace")}>{t("nav.trace")}</Item>
                  <Item icon={Layers} value="batch" onSelect={() => go("/batch")}>{t("nav.batch")}</Item>
                  <Item icon={Wrench} value="tools" onSelect={() => go("/tools")}>{t("nav.tools")}</Item>
                  <Item icon={Eye} value="watch" onSelect={() => go("/watch")}>{t("nav.watch")}</Item>
                  <Item icon={Braces} value="api" onSelect={() => go("/api")}>{t("nav.api")}</Item>
                </Command.Group>
                {history.length > 0 && (
                  <Command.Group heading="Recent">
                    {history.slice(0, 6).map((h) => (
                      <Item key={h} icon={History} value={`recent ${h}`} onSelect={() => go(`/ip/${encodeURIComponent(h)}`)}>{h}</Item>
                    ))}
                  </Command.Group>
                )}
                {current && (
                  <Command.Group heading="Current result">
                    <Item icon={CornerDownLeft} value="copy ip" onSelect={() => run(async () => (await copyText(current.ip)) && toast.success(`${t("act.copied")} ${current.ip}`))}>{t("act.copy")} {current.ip}</Item>
                    <Item icon={Download} value="export csv" onSelect={() => run(() => download(`tracker-${current.ip}.csv`, toCsv([current]), "text/csv"))}>{t("act.export")} CSV</Item>
                    <Item icon={Download} value="export geojson" onSelect={() => run(() => download(`tracker-${current.ip}.geojson`, JSON.stringify(toGeoJson([current]), null, 2), "application/geo+json"))}>{t("act.export")} GeoJSON</Item>
                    <Item icon={Download} value="export kml" onSelect={() => run(() => download(`tracker-${current.ip}.kml`, toKml([current]), "application/vnd.google-earth.kml+xml"))}>{t("act.export")} KML</Item>
                  </Command.Group>
                )}
                <Command.Group heading="Preferences">
                  <Item icon={Moon} value="theme dark" onSelect={() => run(() => setTheme("dark"))}>{t("theme.dark")}</Item>
                  <Item icon={Sun} value="theme light" onSelect={() => run(() => setTheme("light"))}>{t("theme.light")}</Item>
                  {(Object.keys(LANGS) as Lang[]).map((code) => (
                    <Item key={code} icon={code === "en" ? Globe2 : Languages} value={`language ${LANGS[code].name} ${LANGS[code].native}`} onSelect={() => run(() => setLang(code))} hint={code}>{LANGS[code].native}</Item>
                  ))}
                </Command.Group>
              </Command.List>
            </Command>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
