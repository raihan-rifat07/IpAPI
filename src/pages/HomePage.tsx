import { useCallback, useEffect, useRef, useState } from "react";
import { LookupForm } from "../features/lookup/LookupForm";
import { LookupResult } from "../features/lookup/LookupResult";
import { RecentLookups } from "../features/lookup/RecentLookups";
import { StreamLog } from "../features/lookup/StreamLog";
import { useRecentLookups } from "../hooks/useRecentLookups";
import { ApiError, lookupSelf, streamLookup } from "../services/api";
import type { LookupResult as LookupResultData } from "../types";

function placeOf(result: LookupResultData): string {
  return [result.city, result.country].filter(Boolean).join(", ") || "Unknown";
}

export function HomePage() {
  const [input, setInput] = useState("");
  const [result, setResult] = useState<LookupResultData | null>(null);
  const [steps, setSteps] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selfNote, setSelfNote] = useState<string | null>(null);
  const cancelRef = useRef<(() => void) | null>(null);
  const { recent, record, clear } = useRecentLookups();

  const showResult = useCallback(
    (data: LookupResultData) => {
      setResult(data);
      setInput(data.ip);
      record(data.ip, placeOf(data));
    },
    [record],
  );

  const runSelf = useCallback(async () => {
    cancelRef.current?.();
    setBusy(true);
    setError(null);
    setSteps([]);
    try {
      const data = await lookupSelf();
      if ("message" in data) {
        setSelfNote(
          `Your connection reaches this server as ${data.ip} (${data.classification.type}), so a self lookup is not possible from here. Enter a public IP instead.`,
        );
        setResult(null);
      } else {
        setSelfNote(null);
        showResult(data);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Self lookup failed.");
    } finally {
      setBusy(false);
    }
  }, [showResult]);

  const runLookup = useCallback(
    (ip: string) => {
      cancelRef.current?.();
      setBusy(true);
      setError(null);
      setSelfNote(null);
      setSteps([]);
      cancelRef.current = streamLookup(ip, {
        onStep: (message) => setSteps((prev) => [...prev, message]),
        onResult: (data) => {
          setBusy(false);
          showResult(data);
        },
        onError: (message) => {
          setBusy(false);
          setError(message);
        },
      });
    },
    [showResult],
  );

  useEffect(() => {
    void runSelf();
    return () => cancelRef.current?.();
    // Self lookup runs once on first load to prefill the visitor's own IP.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className="page">
      <div className="page-head">
        <h1>IP lookup</h1>
        <p>
          Geolocation, ASN, ISP, reverse DNS, local time, and a heuristic risk score for any public
          IPv4 or IPv6 address.
        </p>
      </div>

      <LookupForm
        value={input}
        busy={busy}
        onChange={setInput}
        onSubmit={runLookup}
        onSelf={() => void runSelf()}
      />

      {selfNote ? <p className="notice">{selfNote}</p> : null}
      {error ? (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      ) : null}
      <StreamLog steps={steps} busy={busy} />

      {result ? <LookupResult result={result} /> : null}

      <RecentLookups
        recent={recent}
        onPick={(ip) => {
          setInput(ip);
          runLookup(ip);
        }}
        onClear={clear}
      />
    </main>
  );
}
