import { homedir } from "node:os";
import { join } from "node:path";
import type { EngineConfig } from "./engine";
import type { FeedMode } from "./intel/feeds";

type Env = Record<string, string | undefined>;

const clean = (value: string | undefined): string | undefined => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
};

const list = (value: string | undefined): string[] | undefined => {
  const text = clean(value);
  return text ? text.split(",").map((s) => s.trim()).filter(Boolean) : undefined;
};

const bool = (value: string | undefined): boolean | undefined => {
  const text = clean(value);
  return text === undefined ? undefined : /^(1|true|yes|on)$/i.test(text);
};

const number = (value: string | undefined): number | undefined => {
  const text = clean(value);
  const n = text === undefined ? NaN : Number(text);
  return Number.isFinite(n) ? n : undefined;
};

export function configFromEnv(env: Env, defaults: EngineConfig = {}): EngineConfig {
  const feeds = clean(env.TRACKER_FEEDS) as FeedMode | undefined;
  const ttl = number(env.TRACKER_CACHE_TTL_SEC);
  return {
    ...defaults,
    dataDir: clean(env.TRACKER_DATA_DIR) ?? defaults.dataDir,
    keys: {
      ipinfo: clean(env.IPINFO_TOKEN) ?? defaults.keys?.ipinfo,
      ipapiIs: clean(env.IPAPI_IS_KEY) ?? defaults.keys?.ipapiIs,
      abuseipdb: clean(env.ABUSEIPDB_KEY) ?? defaults.keys?.abuseipdb,
      virustotal: clean(env.VIRUSTOTAL_KEY) ?? defaults.keys?.virustotal,
    },
    feeds: feeds && ["off", "cache", "auto"].includes(feeds) ? feeds : defaults.feeds,
    feedRefreshHours: number(env.TRACKER_FEED_REFRESH_HOURS) ?? defaults.feedRefreshHours,
    dnsServers: list(env.TRACKER_DNS_SERVERS) ?? defaults.dnsServers,
    providers: list(env.TRACKER_PROVIDERS) ?? defaults.providers,
    cacheTtlMs: ttl === undefined ? defaults.cacheTtlMs : ttl * 1000,
    allowPrivateProbes: bool(env.TRACKER_ALLOW_PRIVATE_PROBES) ?? defaults.allowPrivateProbes,
    dnsblZones: list(env.TRACKER_DNSBL_ZONES) ?? defaults.dnsblZones,
  };
}

export function defaultDataDir(env: Env = process.env): string {
  const explicit = clean(env.TRACKER_DATA_DIR);
  if (explicit) return explicit;
  if (process.platform === "win32") return join(clean(env.LOCALAPPDATA) ?? join(homedir(), "AppData", "Local"), "tracker");
  return join(clean(env.XDG_CACHE_HOME) ?? join(homedir(), ".cache"), "tracker");
}
