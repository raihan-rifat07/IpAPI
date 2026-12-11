import { Icon } from "../../components/ui/Icon";
import type { RecentLookup } from "../../hooks/useRecentLookups";

export function RecentLookups({
  recent,
  onPick,
  onClear,
}: {
  recent: RecentLookup[];
  onPick: (ip: string) => void;
  onClear: () => void;
}) {
  if (recent.length === 0) return null;
  return (
    <section className="recent" aria-label="Recent lookups">
      <div className="recent-head">
        <h2>Recent lookups</h2>
        <button type="button" className="button button-quiet button-small" onClick={onClear}>
          <Icon name="trash" size={13} />
          Clear
        </button>
      </div>
      <ul className="recent-list">
        {recent.map((item) => (
          <li key={item.ip}>
            <button type="button" className="recent-item" onClick={() => onPick(item.ip)}>
              <span className="mono recent-ip">{item.ip}</span>
              <span className="recent-place">{item.place}</span>
              <Icon name="arrow-right" size={14} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
