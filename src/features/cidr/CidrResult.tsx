import { CopyButton } from "../../components/ui/CopyButton";
import { FieldRow } from "../../components/ui/FieldRow";
import { formatNumber } from "../../lib/format";
import type { CidrResult as CidrResultData } from "../../types";

export function CidrResult({ result }: { result: CidrResultData }) {
  return (
    <section className="result-panel" aria-label={`CIDR result for ${result.input}`}>
      <div className="result-head">
        <div className="result-title">
          <h2 className="result-ip mono">{result.input}</h2>
          <p className="result-meta mono">
            IPv{result.version} · /{result.prefix} prefix
          </p>
        </div>
        <div className="result-actions">
          <CopyButton text={JSON.stringify(result, null, 2)} label="Copy JSON" />
        </div>
      </div>

      {result.version === 4 ? (
        <div className="result-grid result-grid-two">
          <div className="result-group">
            <h3>Addresses</h3>
            <dl>
              <FieldRow label="Network" mono>
                {result.network}
              </FieldRow>
              <FieldRow label="Broadcast" mono>
                {result.broadcast}
              </FieldRow>
              <FieldRow label="First usable" mono>
                {result.firstUsable}
              </FieldRow>
              <FieldRow label="Last usable" mono>
                {result.lastUsable}
              </FieldRow>
            </dl>
          </div>
          <div className="result-group">
            <h3>Masks and size</h3>
            <dl>
              <FieldRow label="Netmask" mono>
                {result.netmask}
              </FieldRow>
              <FieldRow label="Wildcard mask" mono>
                {result.wildcardMask}
              </FieldRow>
              <FieldRow label="Total hosts" mono>
                {formatNumber(result.totalHosts)}
              </FieldRow>
              <FieldRow label="Usable hosts" mono>
                {formatNumber(result.usableHosts)}
              </FieldRow>
            </dl>
          </div>
        </div>
      ) : (
        <div className="result-group">
          <dl>
            <FieldRow label="Network" mono>
              {result.network}
            </FieldRow>
            <FieldRow label="Total addresses" mono>
              {BigInt(result.totalAddresses).toLocaleString("en-US")}
            </FieldRow>
          </dl>
          <p className="result-note">{result.note}</p>
        </div>
      )}
    </section>
  );
}
