import { CopyButton } from "../../components/ui/CopyButton";
import { FieldRow } from "../../components/ui/FieldRow";
import { Icon } from "../../components/ui/Icon";
import { dash, formatCoordinates, yesNo } from "../../lib/format";
import type { LookupResult as LookupResultData } from "../../types";
import { RiskMeter } from "./RiskMeter";

function placeLine(result: LookupResultData): string {
  return [result.city, result.region, result.country].filter(Boolean).join(", ") || "Unknown location";
}

export function LookupResult({ result }: { result: LookupResultData }) {
  const meta = result.countryMeta;
  const hasCoords = result.lat !== null && result.lon !== null;
  const mapUrl = hasCoords
    ? `https://www.openstreetmap.org/?mlat=${result.lat}&mlon=${result.lon}#map=11/${result.lat}/${result.lon}`
    : null;

  return (
    <section className="result-panel" aria-label={`Lookup result for ${result.ip}`}>
      <div className="result-head">
        <div className="result-title">
          <h2 className="result-ip mono">{result.ip}</h2>
          <p className="result-place">{placeLine(result)}</p>
          <p className="result-meta mono">
            IPv{result.classification.version ?? "?"} · {result.classification.type ?? "public"} · via{" "}
            {result.provider}
            {result.cached ? " · cached" : ""}
          </p>
        </div>
        <div className="result-actions">
          {mapUrl ? (
            <a className="button button-quiet button-small" href={mapUrl} target="_blank" rel="noreferrer">
              <Icon name="map-pin" size={14} />
              Map
              <Icon name="external-link" size={12} />
            </a>
          ) : null}
          <CopyButton text={JSON.stringify(result, null, 2)} label="Copy JSON" />
        </div>
      </div>

      <div className="result-grid">
        <div className="result-group">
          <h3>Location</h3>
          <dl>
            <FieldRow label="Country">
              {dash(result.country)}
              {result.countryCode ? <span className="mono muted"> ({result.countryCode})</span> : null}
            </FieldRow>
            <FieldRow label="Region">{dash(result.region)}</FieldRow>
            <FieldRow label="City">{dash(result.city)}</FieldRow>
            <FieldRow label="Postal code" mono>
              {dash(result.zip)}
            </FieldRow>
            <FieldRow label="Coordinates" mono>
              {hasCoords ? formatCoordinates(result.lat as number, result.lon as number) : "—"}
            </FieldRow>
            <FieldRow label="Timezone" mono>
              {dash(result.timezone)}
            </FieldRow>
            <FieldRow label="Local time">{dash(result.localTime)}</FieldRow>
            {meta?.callingCode ? (
              <FieldRow label="Calling code" mono>
                {meta.callingCode}
              </FieldRow>
            ) : null}
            {meta?.currency ? (
              <FieldRow label="Currency" mono>
                {meta.currency}
              </FieldRow>
            ) : null}
            {meta?.languages?.length ? (
              <FieldRow label="Languages">{meta.languages.join(", ")}</FieldRow>
            ) : null}
          </dl>
        </div>

        <div className="result-group">
          <h3>Network</h3>
          <dl>
            <FieldRow label="ISP">{dash(result.isp)}</FieldRow>
            <FieldRow label="Organization">{dash(result.org)}</FieldRow>
            <FieldRow label="ASN" mono>
              {dash(result.asn)}
            </FieldRow>
            <FieldRow label="ASN name" mono>
              {dash(result.asnName)}
            </FieldRow>
            <FieldRow label="Reverse DNS" mono>
              {dash(result.reverseHost)}
            </FieldRow>
            <FieldRow label="Mobile network">{yesNo(result.mobile)}</FieldRow>
            <FieldRow label="Proxy / VPN">{yesNo(result.proxy)}</FieldRow>
            <FieldRow label="Hosting / datacenter">{yesNo(result.hosting)}</FieldRow>
          </dl>
        </div>

        <div className="result-group">
          <h3>Risk</h3>
          <RiskMeter risk={result.risk} />
        </div>
      </div>
    </section>
  );
}
