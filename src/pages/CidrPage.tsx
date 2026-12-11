import { useCallback, useEffect, useState } from "react";
import { CidrForm } from "../features/cidr/CidrForm";
import { CidrResult } from "../features/cidr/CidrResult";
import { ApiError, calculateCidr } from "../services/api";
import type { CidrResult as CidrResultData } from "../types";

export function CidrPage() {
  const [input, setInput] = useState("192.168.1.0/24");
  const [result, setResult] = useState<CidrResultData | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async (value: string) => {
    setBusy(true);
    setError(null);
    try {
      setResult(await calculateCidr(value));
    } catch (err) {
      setResult(null);
      setError(err instanceof ApiError ? err.message : "CIDR calculation failed.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void run("192.168.1.0/24");
  }, [run]);

  return (
    <main className="page">
      <div className="page-head">
        <h1>CIDR calculator</h1>
        <p>
          Network, broadcast, masks, and usable host range for an IPv4 block. IPv6 blocks report
          prefix size and total address count.
        </p>
      </div>

      <CidrForm value={input} busy={busy} onChange={setInput} onSubmit={(value) => void run(value)} />

      {error ? (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      ) : null}
      {result ? <CidrResult result={result} /> : null}
    </main>
  );
}
