import { useCallback, useState } from "react";

const STORAGE_KEY = "ip-intel:recent-lookups";
const MAX_RECENT = 8;

export interface RecentLookup {
  ip: string;
  place: string;
  at: number;
}

function readStored(): RecentLookup[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RecentLookup[];
    return Array.isArray(parsed) ? parsed.filter((item) => item && item.ip) : [];
  } catch {
    return [];
  }
}

export function useRecentLookups() {
  const [recent, setRecent] = useState<RecentLookup[]>(() => readStored());

  const record = useCallback((ip: string, place: string) => {
    setRecent((prev) => {
      const next = [
        { ip, place, at: Date.now() },
        ...prev.filter((item) => item.ip !== ip),
      ].slice(0, MAX_RECENT);
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Storage unavailable (private mode); recents stay in memory.
      }
      return next;
    });
  }, []);

  const clear = useCallback(() => {
    setRecent([]);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Nothing to clear.
    }
  }, []);

  return { recent, record, clear };
}
