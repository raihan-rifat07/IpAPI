import { Icon } from "../../components/ui/Icon";

export function BatchForm({
  value,
  busy,
  onChange,
  onSubmit,
}: {
  value: string;
  busy: boolean;
  onChange: (value: string) => void;
  onSubmit: (ips: string[]) => void;
}) {
  const ips = value
    .split(/[\s,]+/)
    .map((part) => part.trim())
    .filter(Boolean);

  return (
    <div className="tool-panel">
      <form
        className="lookup-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (ips.length > 0) onSubmit(ips);
        }}
      >
        <label className="field-label" htmlFor="batch-input">
          IP addresses, one per line or comma-separated (max 20)
        </label>
        <textarea
          id="batch-input"
          className="text-area mono"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={"8.8.8.8\n1.1.1.1\n9.9.9.9"}
          rows={5}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
        />
        <div className="batch-actions">
          <button type="submit" className="button button-primary" disabled={busy || ips.length === 0}>
            <Icon name="search" size={15} />
            {busy ? "Looking up" : `Look up ${ips.length || ""}`.trim()}
          </button>
          <span className="batch-count mono">{ips.length} / 20</span>
        </div>
      </form>
    </div>
  );
}
