import { useEffect, useState } from "react";
import { EndpointCard } from "../features/docs/EndpointCard";
import { ENDPOINTS } from "../features/docs/endpoints";
import { formatNumber, formatUptime } from "../lib/format";
import { getStats } from "../services/api";
import type { StatsResult } from "../types";

export function DocsPage() {
  const [stats, setStats] = useState<StatsResult | null>(null);

  useEffect(() => {
    let cancelled = false;
    getStats()
      .then((data) => {
        if (!cancelled) setStats(data);
      })
      .catch(() => {
        if (!cancelled) setStats(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="page">
      <div className="page-head">
        <h1>API docs</h1>
        <p>
          Every endpoint returns JSON except the stream, which is Server-Sent Events. No API key is
          required. Errors use the shape{" "}
          <code className="mono inline-code">{"{ \"status\": false, \"error\": \"...\" }"}</code>.
        </p>
      </div>

      <section className="docs-facts" aria-label="Limits and instance status">
        <div className="fact">
          <span className="fact-label">General limit</span>
          <span className="fact-value mono">120 req/min/IP</span>
        </div>
        <div className="fact">
          <span className="fact-label">Batch and stream limit</span>
          <span className="fact-value mono">30 req/min/IP</span>
        </div>
        <div className="fact">
          <span className="fact-label">Cache</span>
          <span className="fact-value mono">300s TTL</span>
        </div>
        <div className="fact">
          <span className="fact-label">This instance</span>
          <span className="fact-value mono">
            {stats
              ? `up ${formatUptime(stats.uptimeSeconds)} · ${formatNumber(stats.totalLookups)} lookups`
              : "status unavailable"}
          </span>
        </div>
      </section>

      <div className="endpoint-list">
        {ENDPOINTS.map((endpoint) => (
          <EndpointCard key={endpoint.path} endpoint={endpoint} />
        ))}
      </div>
    </main>
  );
}
