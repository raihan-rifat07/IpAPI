import { useEffect, useState } from "react";
import { getHealth } from "../../services/api";
import { formatNumber, formatUptime } from "../../lib/format";
import type { HealthResult } from "../../types";

export function Footer() {
  const [health, setHealth] = useState<HealthResult | null>(null);

  useEffect(() => {
    let cancelled = false;
    getHealth()
      .then((data) => {
        if (!cancelled) setHealth(data);
      })
      .catch(() => {
        if (!cancelled) setHealth(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <span>IP Intel — geolocation, ASN, reverse DNS, CIDR tools</span>
        {health ? (
          <span className="footer-stats mono">
            up {formatUptime(health.uptime)} · {formatNumber(health.totalLookups)} lookups · cache{" "}
            {formatNumber(health.cache.items)}/{formatNumber(health.cache.maxItems)}
          </span>
        ) : (
          <span className="footer-stats">API status unavailable</span>
        )}
      </div>
    </footer>
  );
}
