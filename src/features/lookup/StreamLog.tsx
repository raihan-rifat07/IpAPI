export function StreamLog({ steps, busy }: { steps: string[]; busy: boolean }) {
  if (steps.length === 0) return null;
  return (
    <div className="stream-log" aria-live="polite">
      {steps.map((step, index) => (
        <p key={`${index}-${step}`} className="stream-step mono">
          <span className="stream-mark" aria-hidden="true">
            {busy && index === steps.length - 1 ? "›" : "·"}
          </span>
          {step}
        </p>
      ))}
    </div>
  );
}
