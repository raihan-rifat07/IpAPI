import { BellRing, Eye, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { diffLookup } from "@tracker/core/diff";
import { Btn, Card, Chip, Flag, Input, PageHead, Segmented } from "../components/ui";
import { api } from "../lib/api";
import { useStore } from "../lib/store";
import { ago, useNow } from "../lib/utils";

export default function Watch() {
  const watch = useStore((s) => s.watch);
  const addWatch = useStore((s) => s.addWatch);
  const removeWatch = useStore((s) => s.removeWatch);
  const updateWatch = useStore((s) => s.updateWatch);
  const lang = useStore((s) => s.lang);
  const [value, setValue] = useState("");
  const [every, setEvery] = useState<"1" | "5" | "15">("5");
  const [busy, setBusy] = useState(false);
  const now = useNow(5000);
  const state = useRef(watch);
  state.current = watch;

  const check = useCallback(
    async (target: string) => {
      const item = useStore.getState().watch.find((w) => w.target === target);
      try {
        const next = await api.lookup(target, { lang, fresh: "1" });
        const changes = item?.last ? diffLookup(item.last, next) : [];
        useStore.getState().updateWatch(target, { last: next, changes: changes.length ? changes : item?.changes ?? [], checkedAt: Date.now(), error: undefined });
        if (changes.length && "Notification" in window && Notification.permission === "granted") new Notification(`Tracker: ${target} changed`, { body: changes.map((c) => `${c.field}: ${c.from} → ${c.to}`).join("\n") });
      } catch (error) {
        useStore.getState().updateWatch(target, { checkedAt: Date.now(), error: (error as Error).message });
      }
    },
    [lang],
  );

  const checkAll = useCallback(async () => {
    setBusy(true);
    for (const item of state.current) await check(item.target);
    setBusy(false);
  }, [check]);

  useEffect(() => {
    const id = setInterval(checkAll, Number(every) * 60_000);
    return () => clearInterval(id);
  }, [every, checkAll]);

  useEffect(() => {
    for (const item of state.current) if (!item.checkedAt) void check(item.target);
  }, [watch.length, check]);

  return (
    <div>
      <PageHead title="Watchlist" sub="Track addresses over time. Tracker re-checks them while this page is open and highlights any change in location, network or risk.">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented id="every" value={every} onChange={setEvery} options={[{ value: "1", label: "1 min" }, { value: "5", label: "5 min" }, { value: "15", label: "15 min" }]} />
          <Btn icon={RefreshCw} disabled={busy || !watch.length} onClick={checkAll}>Check now</Btn>
          {"Notification" in window && Notification.permission === "default" && <Btn icon={BellRing} onClick={() => Notification.requestPermission()}>Notify</Btn>}
        </div>
      </PageHead>
      <form className="mb-6 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (value.trim()) { addWatch(value.trim()); setValue(""); } }}>
        <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder="IP address or hostname" className="font-mono" />
        <Btn variant="solid" icon={Plus} type="submit">Add</Btn>
      </form>
      {!watch.length && (
        <Card className="py-10 text-center" icon={Eye}>
          <p className="text-muted">Nothing is being watched yet. Add an address above, or use the eye button in the action bar on any result.</p>
        </Card>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {watch.map((item, i) => (
          <Card key={item.target} index={i} title={item.checkedAt ? `Checked ${ago(item.checkedAt, now)}` : "Waiting"} action={<button type="button" aria-label="Remove" onClick={() => removeWatch(item.target)} className="text-muted hover:text-bad"><Trash2 size={15} /></button>}>
            <div className="flex items-center gap-3">
              <Flag code={item.last?.location.countryCode} square size={36} className="rounded-lg" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-mono text-lg font-semibold">{item.target}</p>
                <p className="truncate text-sm text-muted">{item.last ? [item.last.location.city, item.last.location.country, item.last.network.org].filter(Boolean).join(" · ") : item.error ?? "Checking..."}</p>
              </div>
              {item.last && <Chip tone={item.last.security.level === "low" ? "ok" : item.last.security.level === "moderate" ? "warn" : "bad"}>{item.last.security.score}</Chip>}
            </div>
            {item.error && <p className="mt-3 text-sm text-bad">{item.error}</p>}
            {item.changes.length > 0 ? (
              <ul className="mt-4 space-y-1.5 border-t border-line pt-3 text-sm">
                {item.changes.map((c) => (
                  <li key={c.field} className="flex items-baseline gap-2"><Chip tone="warn">{c.field}</Chip><span className="text-muted line-through">{c.from}</span><span>→</span><span>{c.to}</span></li>
                ))}
              </ul>
            ) : (
              item.last && <p className="mt-4 border-t border-line pt-3 text-sm text-muted">No changes detected.</p>
            )}
            <div className="mt-3"><Btn size="sm" variant="ghost" onClick={() => updateWatch(item.target, { changes: [] })}>Clear changes</Btn></div>
          </Card>
        ))}
      </div>
    </div>
  );
}
