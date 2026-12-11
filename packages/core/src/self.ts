import { fetchJson, fetchText } from "./http";
import { classifyIP, formatIP, parseIP } from "./net/ip";

type Source = (signal: AbortSignal) => Promise<string | undefined>;

const SOURCES: Source[] = [
  async (signal) => (await fetchJson<{ ip?: string }>("https://api64.ipify.org?format=json", { signal, timeoutMs: 4000 })).ip,
  async (signal) => (await fetchJson<{ ip?: string }>("https://ipwho.is/", { signal, timeoutMs: 4000 })).ip,
  async (signal) => fetchText("https://icanhazip.com", { signal, timeoutMs: 4000 }),
];

let cached: { ip: string; at: number } | undefined;

export async function detectPublicIp(signal?: AbortSignal): Promise<string | undefined> {
  if (cached && Date.now() - cached.at < 600_000) return cached.ip;
  const controller = new AbortController();
  const combined = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
  try {
    const ip = await Promise.any(
      SOURCES.map(async (source) => {
        const value = (await source(combined))?.trim();
        const parsed = value ? parseIP(value) : null;
        if (!parsed || classifyIP(parsed) !== "public") throw new Error("not a public address");
        return formatIP(parsed);
      }),
    );
    cached = { ip, at: Date.now() };
    return ip;
  } catch {
    return undefined;
  } finally {
    controller.abort();
  }
}
