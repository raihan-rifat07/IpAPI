import type {
  AsnResult,
  BlocklistResult,
  CompareResult,
  DnsResult,
  EmailAnalysis,
  FeedStatus,
  IntelExtras,
  LookupResult,
  LookupStep,
  PingResult,
  PortsResult,
  ProviderStatus,
  StatsSnapshot,
  TraceHop,
  WhoisResult,
} from "@tracker/core/types";
import type { BatchItem } from "@tracker/core";

const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? "";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${BASE}${path}`, init);
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error((body as { error?: string } | null)?.error ?? `Request failed (${response.status})`);
  return body as T;
}

const enc = encodeURIComponent;

export const api = {
  compare: (target: string, lang: string) => request<CompareResult>(`/api/ip/${enc(target)}/compare?lang=${lang}`),
  lookup: (target: string, params: Record<string, string> = {}) => request<LookupResult>(`/api/ip/${enc(target)}?${new URLSearchParams(params)}`),
  intel: (ip: string) => request<IntelExtras>(`/api/ip/${enc(ip)}/intel`),
  dns: (host: string, types?: string) => request<DnsResult>(`/api/dns/${enc(host)}${types ? `?type=${types}` : ""}`),
  whois: (target: string) => request<WhoisResult>(`/api/whois/${enc(target)}`),
  asn: (asn: string) => request<AsnResult>(`/api/asn/${enc(asn)}`),
  blocklist: (target: string) => request<BlocklistResult>(`/api/ip/${enc(target)}/blocklist`),
  ports: (target: string, ports: string) => request<PortsResult>(`/api/ip/${enc(target)}/ports?ports=${enc(ports)}`),
  ping: (target: string, port: number) => request<PingResult>(`/api/ip/${enc(target)}/ping?port=${port}&count=5`),
  email: (raw: string) => request<EmailAnalysis>("/api/email", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ raw }) }),
  batch: (targets: string[], params: { lang: string; strategy: string; intel?: boolean }) =>
    request<{ count: number; results: BatchItem[] }>("/api/batch", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ targets, ...params }),
    }),
  providers: () => request<ProviderStatus[]>("/api/providers"),
  feeds: () => request<FeedStatus[]>("/api/feeds"),
  stats: () => request<StatsSnapshot>("/api/stats"),
  health: () => request<{ ok: boolean; version: string; uptimeSec: number }>("/api/health"),
};

export interface StreamHandlers {
  step?: (step: LookupStep) => void;
  result?: (result: LookupResult) => void;
  hop?: (hop: TraceHop) => void;
  done?: () => void;
  error?: (message: string) => void;
}

export function openStream(path: string, on: StreamHandlers): () => void {
  const source = new EventSource(`${BASE}${path}`);
  let finished = false;
  const finish = () => {
    finished = true;
    source.close();
  };
  const read = <T>(event: Event) => JSON.parse((event as MessageEvent<string>).data) as T;
  source.addEventListener("step", (e) => on.step?.(read(e)));
  source.addEventListener("hop", (e) => on.hop?.(read(e)));
  source.addEventListener("result", (e) => {
    on.result?.(read(e));
    finish();
  });
  source.addEventListener("done", () => {
    on.done?.();
    finish();
  });
  source.addEventListener("error", (e) => {
    if (finished) return;
    const data = (e as MessageEvent).data;
    let message = "Connection lost";
    if (typeof data === "string") {
      try {
        message = (JSON.parse(data) as { error: string }).error;
      } catch {
        message = "Request failed";
      }
    }
    on.error?.(message);
    finish();
  });
  return finish;
}

export const apiBase = () => BASE || window.location.origin;
