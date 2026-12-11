import { CopyButton } from "../../components/ui/CopyButton";
import { dash } from "../../lib/format";
import type { BatchResult } from "../../types";

export function BatchResults({ result }: { result: BatchResult }) {
  return (
    <section className="result-panel" aria-label="Batch lookup results">
      <div className="result-head">
        <div className="result-title">
          <h2 className="result-heading">
            {result.count} {result.count === 1 ? "address" : "addresses"}
          </h2>
          <p className="result-meta mono">
            {result.results.filter((entry) => entry.status).length} resolved ·{" "}
            {result.results.filter((entry) => !entry.status).length} failed
          </p>
        </div>
        <div className="result-actions">
          <CopyButton text={JSON.stringify(result, null, 2)} label="Copy JSON" />
        </div>
      </div>

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">IP</th>
              <th scope="col">Location</th>
              <th scope="col">ISP / ASN</th>
              <th scope="col">Risk</th>
            </tr>
          </thead>
          <tbody>
            {result.results.map((entry) =>
              entry.status ? (
                <tr key={entry.ip}>
                  <td className="mono">{entry.ip}</td>
                  <td>
                    {[entry.city, entry.country].filter(Boolean).join(", ") || "—"}
                  </td>
                  <td>
                    {dash(entry.isp)}
                    {entry.asn ? <span className="mono muted"> · {entry.asn}</span> : null}
                  </td>
                  <td>
                    <span className={`risk-dot risk-${entry.risk.level}`} aria-hidden="true" />
                    {entry.risk.level} <span className="mono muted">{entry.risk.score}</span>
                  </td>
                </tr>
              ) : (
                <tr key={entry.ip} className="row-error">
                  <td className="mono">{entry.ip}</td>
                  <td colSpan={3}>{entry.error}</td>
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
