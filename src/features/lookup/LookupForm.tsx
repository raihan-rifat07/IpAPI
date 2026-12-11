import { Icon } from "../../components/ui/Icon";

const EXAMPLES = ["8.8.8.8", "1.1.1.1", "9.9.9.9"];

export function LookupForm({
  value,
  busy,
  onChange,
  onSubmit,
  onSelf,
}: {
  value: string;
  busy: boolean;
  onChange: (value: string) => void;
  onSubmit: (ip: string) => void;
  onSelf: () => void;
}) {
  return (
    <div className="tool-panel">
      <form
        className="lookup-form"
        onSubmit={(event) => {
          event.preventDefault();
          const ip = value.trim();
          if (ip) onSubmit(ip);
        }}
      >
        <label className="field-label" htmlFor="ip-input">
          IP address
        </label>
        <div className="lookup-row">
          <input
            id="ip-input"
            className="text-input mono"
            type="text"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder="8.8.8.8"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            inputMode="text"
          />
          <button type="submit" className="button button-primary" disabled={busy || !value.trim()}>
            <Icon name="search" size={15} />
            {busy ? "Looking up" : "Look up"}
          </button>
          <button type="button" className="button button-secondary" onClick={onSelf} disabled={busy}>
            My IP
          </button>
        </div>
      </form>
      <div className="example-row">
        <span className="example-label">Examples</span>
        {EXAMPLES.map((ip) => (
          <button
            key={ip}
            type="button"
            className="example-chip mono"
            onClick={() => {
              onChange(ip);
              onSubmit(ip);
            }}
            disabled={busy}
          >
            {ip}
          </button>
        ))}
      </div>
    </div>
  );
}
