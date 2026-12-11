import { useCallback, useEffect, useRef, useState } from "react";
import type { LookupResult, LookupStep } from "@tracker/core/types";
import { openStream } from "./api";
import { useStore } from "./store";

function upsert(steps: LookupStep[], step: LookupStep): LookupStep[] {
  const index = steps.findIndex((s) => s.id === step.id);
  if (index === -1) return [...steps, step];
  const next = steps.slice();
  next[index] = step;
  return next;
}

export function useLookup() {
  const lang = useStore((s) => s.lang);
  const strategy = useStore((s) => s.strategy);
  const setCurrent = useStore((s) => s.setCurrent);
  const pushHistory = useStore((s) => s.pushHistory);
  const [steps, setSteps] = useState<LookupStep[]>([]);
  const [result, setResult] = useState<LookupResult>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const stop = useRef<() => void>(undefined);

  const run = useCallback(
    (target: string | null, fresh = false) => {
      stop.current?.();
      setSteps([]);
      setError(undefined);
      setLoading(true);
      const query = new URLSearchParams({ lang, strategy });
      if (fresh) query.set("fresh", "1");
      const path = target === null ? `/api/me/stream?${query}` : `/api/ip/${encodeURIComponent(target)}/stream?${query}`;
      stop.current = openStream(path, {
        step: (step) => setSteps((prev) => upsert(prev, step)),
        result: (next) => {
          setResult(next);
          setCurrent(next);
          setLoading(false);
          if (target !== null && next.kind === "public") pushHistory(target);
        },
        error: (message) => {
          setError(message);
          setLoading(false);
        },
      });
    },
    [lang, strategy, setCurrent, pushHistory],
  );

  useEffect(() => () => stop.current?.(), []);

  return { steps, result, error, loading, run };
}
