import { useCallback, useState } from "react";
import { BatchForm } from "../features/batch/BatchForm";
import { BatchResults } from "../features/batch/BatchResults";
import { ApiError, batchLookup } from "../services/api";
import type { BatchResult } from "../types";

export function BatchPage() {
  const [input, setInput] = useState("8.8.8.8\n1.1.1.1\n9.9.9.9");
  const [result, setResult] = useState<BatchResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async (ips: string[]) => {
    setBusy(true);
    setError(null);
    try {
      setResult(await batchLookup(ips));
    } catch (err) {
      setResult(null);
      setError(err instanceof ApiError ? err.message : "Batch lookup failed.");
    } finally {
      setBusy(false);
    }
  }, []);

  return (
    <main className="page">
      <div className="page-head">
        <h1>Batch lookup</h1>
        <p>Resolve up to 20 public IP addresses in one request. Private and invalid entries are reported per row.</p>
      </div>

      <BatchForm value={input} busy={busy} onChange={setInput} onSubmit={(ips) => void run(ips)} />

      {error ? (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      ) : null}
      {result ? <BatchResults result={result} /> : null}
    </main>
  );
}
