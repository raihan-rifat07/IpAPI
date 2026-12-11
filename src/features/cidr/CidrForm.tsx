import { Icon } from "../../components/ui/Icon";

const EXAMPLES = ["192.168.1.0/24", "10.0.0.0/8", "172.16.0.0/12", "2001:db8::/32"];

export function CidrForm({
  value,
  busy,
  onChange,
  onSubmit,
}: {
  value: string;
  busy: boolean;
  onChange: (value: string) => void;
  onSubmit: (input: string) => void;
}) {
  return (
    <div className="tool-panel">
      <form
        className="lookup-form"
        onSubmit={(event) => {
          event.preventDefault();
          const input = value.trim();
          if (input) onSubmit(input);
        }}
      >
        <label className="field-label" htmlFor="cidr-input">
          CIDR block
        </label>
        <div className="lookup-row">
          <input
            id="cidr-input"
            className="text-input mono"
            type="text"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder="192.168.1.0/24"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
          />
          <button type="submit" className="button button-primary" disabled={busy || !value.trim()}>
            <Icon name="search" size={15} />
            {busy ? "Calculating" : "Calculate"}
          </button>
        </div>
      </form>
      <div className="example-row">
        <span className="example-label">Examples</span>
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            className="example-chip mono"
            onClick={() => {
              onChange(example);
              onSubmit(example);
            }}
            disabled={busy}
          >
            {example}
          </button>
        ))}
      </div>
    </div>
  );
}
