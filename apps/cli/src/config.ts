import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export interface CliConfig {
  strategy?: "local" | "fallback" | "merge";
  lang?: string;
  format?: string;
  feeds?: "off" | "cache" | "auto";
  keys?: { ipinfo?: string; ipapiIs?: string; abuseipdb?: string; virustotal?: string };
}

export const configPath = (): string =>
  process.env.TRACKER_CONFIG ?? join(process.platform === "win32" ? (process.env.APPDATA ?? join(homedir(), "AppData", "Roaming")) : (process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config")), "tracker", "config.json");

export function loadConfig(): CliConfig {
  try {
    return existsSync(configPath()) ? (JSON.parse(readFileSync(configPath(), "utf8")) as CliConfig) : {};
  } catch {
    return {};
  }
}

export function saveConfig(config: CliConfig): void {
  mkdirSync(dirname(configPath()), { recursive: true });
  writeFileSync(configPath(), `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
}

const KEY_MAP: Record<string, string> = {
  ipinfo: "keys.ipinfo",
  "ipapi-is": "keys.ipapiIs",
  abuseipdb: "keys.abuseipdb",
  virustotal: "keys.virustotal",
  strategy: "strategy",
  lang: "lang",
  format: "format",
  feeds: "feeds",
};

export const CONFIG_KEYS = Object.keys(KEY_MAP);

export function setKey(config: CliConfig, key: string, value: string | undefined): CliConfig {
  const path = KEY_MAP[key];
  if (!path) throw new Error(`Unknown key "${key}". Valid: ${CONFIG_KEYS.join(", ")}`);
  const next = structuredClone(config) as Record<string, unknown>;
  const [head, tail] = path.split(".");
  if (tail) {
    const group = { ...((next[head] as Record<string, unknown>) ?? {}) };
    if (value === undefined) delete group[tail];
    else group[tail] = value;
    next[head] = group;
  } else if (value === undefined) delete next[head];
  else next[head] = value;
  return next as CliConfig;
}
