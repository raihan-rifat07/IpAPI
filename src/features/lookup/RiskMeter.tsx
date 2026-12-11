import type { Risk } from "../../types";

export function RiskMeter({ risk }: { risk: Risk }) {
  return (
    <div className="risk">
      <div className="risk-head">
        <span className={`risk-dot risk-${risk.level}`} aria-hidden="true" />
        <span className="risk-level">{risk.level}</span>
        <span className="risk-score mono">{risk.score} / 100</span>
      </div>
      <div
        className="risk-track"
        role="meter"
        aria-label="Risk score"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={risk.score}
      >
        <div
          className={`risk-fill risk-fill-${risk.level}`}
          style={{ transform: `scaleX(${risk.score / 100})` }}
        />
      </div>
      {risk.reasons.length > 0 ? (
        <ul className="risk-reasons">
          {risk.reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      ) : (
        <p className="risk-none">No proxy, hosting, or mobile signals detected</p>
      )}
      <p className="risk-note">{risk.note}</p>
    </div>
  );
}
