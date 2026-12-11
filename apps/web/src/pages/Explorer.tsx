import { motion } from "motion/react";
import { MapPinOff, RefreshCw, TriangleAlert } from "lucide-react";
import { useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Pipeline } from "../components/Pipeline";
import { ResultView } from "../components/ResultView";
import { SearchBar } from "../components/SearchBar";
import { Btn, Card, Skeleton } from "../components/ui";
import { useLookup } from "../lib/hooks";
import { useStore } from "../lib/store";
import { useT } from "../lib/utils";

const EXAMPLES = ["1.1.1.1", "8.8.8.8", "9.9.9.9", "github.com", "cloudflare.com", "2606:4700:4700::1111", "208.67.222.222", "4.2.2.2"];

export default function Explorer() {
  const t = useT();
  const navigate = useNavigate();
  const params = useParams();
  const target = params.target ? decodeURIComponent(params.target) : undefined;
  const history = useStore((s) => s.history);
  const { steps, result, error, loading, run } = useLookup();

  useEffect(() => {
    run(target ?? null);
  }, [target, run]);

  useEffect(() => {
    const refresh = () => run(target ?? null, true);
    window.addEventListener("tracker:refresh", refresh);
    return () => window.removeEventListener("tracker:refresh", refresh);
  }, [run, target]);

  const go = (value: string) => navigate(`/ip/${encodeURIComponent(value)}`);
  const chips = target ? history.filter((h) => h !== target).slice(0, 6) : EXAMPLES;

  return (
    <div>
      <div className={target || result ? "mb-8" : "mb-10 mt-6 text-center"}>
        {!target && (
          <>
            <motion.h1 initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }} className="mx-auto max-w-3xl text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
              {t("hero.title")}
            </motion.h1>
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.25, duration: 0.7 }} className="mx-auto mb-8 mt-5 max-w-2xl text-base text-muted sm:text-lg">
              {t("hero.sub")}
            </motion.p>
          </>
        )}
        <div className={target ? "" : "mx-auto max-w-2xl"}>
          <SearchBar big={!target} initial={target ?? ""} loading={loading} onSubmit={go} onMe={() => navigate("/")} />
        </div>
        <div className={`mt-4 flex flex-wrap items-center gap-2 ${target ? "" : "justify-center"}`}>
          {chips.length > 0 && <span className="text-xs uppercase tracking-widest text-dim">{target ? "Recent" : t("hero.try")}</span>}
          {chips.map((c) => (
            <button key={c} type="button" onClick={() => go(c)} className="rounded-full border border-line px-3 py-1 font-mono text-xs text-muted transition hover:border-line2 hover:bg-card2 hover:text-fg">
              {c}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <Card className="mb-6" title={t("state.error")} icon={TriangleAlert}>
          <p className="mb-4 text-sm text-muted">{error}</p>
          <Btn icon={RefreshCw} onClick={() => run(target ?? null, true)}>{t("state.retry")}</Btn>
        </Card>
      )}

      {loading && !result && (
        <div className="grid gap-4 lg:grid-cols-6">
          <Card className="lg:col-span-6" title={t("pipeline")}>
            <Pipeline steps={steps} />
          </Card>
          <Skeleton className="h-72 lg:col-span-4" />
          <Skeleton className="h-72 lg:col-span-2" />
          <Skeleton className="h-56 lg:col-span-3" />
          <Skeleton className="h-56 lg:col-span-3" />
        </div>
      )}

      {result && (
        <motion.div animate={{ opacity: loading ? 0.45 : 1 }} transition={{ duration: 0.2 }}>
          {result.kind !== "public" && !result.location.countryCode && (
            <Card className="mb-4" icon={MapPinOff}>
              <p className="text-sm text-muted">{t("state.local")}</p>
            </Card>
          )}
          <ResultView key={result.ip} result={result} />
        </motion.div>
      )}
    </div>
  );
}
