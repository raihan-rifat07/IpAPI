import net from "node:net";
import type { Resolver } from "node:dns/promises";
import { resolveHost } from "../dns";
import { classifyIP, extractHostname, formatIP, isPublicIP, isValidHostname, parseIP, stripPort, unmapIPv4 } from "../net/ip";
import type { PingResult, PortResult, PortsResult } from "../types";

export class ProbeBlocked extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProbeBlocked";
  }
}

export async function resolveProbeTarget(
  target: string,
  resolver: Resolver,
  allowPrivate: boolean,
): Promise<{ ip: string; host?: string }> {
  const literal = parseIP(stripPort(target.trim()));
  if (literal) {
    const ip = unmapIPv4(literal);
    if (!allowPrivate && classifyIP(ip) !== "public") throw new ProbeBlocked("probing non-public addresses is disabled");
    return { ip: formatIP(ip) };
  }
  const host = extractHostname(target);
  if (!host || !isValidHostname(host)) throw new Error("invalid target");
  const found = await resolveHost(resolver, host);
  const all = [...found.v4, ...found.v6];
  if (!all.length) throw new Error(`cannot resolve ${host}`);
  const pick = all.find((a) => isPublicIP(a));
  if (!pick) {
    if (allowPrivate) return { ip: all[0], host };
    throw new ProbeBlocked("target resolves to a non-public address");
  }
  return { ip: pick, host };
}

export const SERVICES: Record<number, string> = {
  20: "ftp-data",
  21: "ftp",
  22: "ssh",
  23: "telnet",
  25: "smtp",
  53: "dns",
  80: "http",
  110: "pop3",
  111: "rpcbind",
  123: "ntp",
  135: "msrpc",
  139: "netbios",
  143: "imap",
  161: "snmp",
  179: "bgp",
  389: "ldap",
  443: "https",
  445: "smb",
  465: "smtps",
  514: "syslog",
  587: "submission",
  631: "ipp",
  993: "imaps",
  995: "pop3s",
  1080: "socks",
  1194: "openvpn",
  1433: "mssql",
  1521: "oracle",
  1723: "pptp",
  2049: "nfs",
  2375: "docker",
  3000: "dev-http",
  3306: "mysql",
  3389: "rdp",
  5060: "sip",
  5432: "postgresql",
  5900: "vnc",
  6379: "redis",
  8080: "http-alt",
  8443: "https-alt",
  9200: "elasticsearch",
  11211: "memcached",
  27017: "mongodb",
};

export const COMMON_PORTS = [21, 22, 23, 25, 53, 80, 110, 143, 443, 445, 587, 993, 995, 1433, 3306, 3389, 5432, 5900, 6379, 8080, 8443, 27017];

export function parsePortSpec(spec: string, max = 1024): number[] {
  const ports = new Set<number>();
  for (const part of spec.split(",")) {
    const piece = part.trim();
    if (!piece) continue;
    const range = piece.match(/^(\d{1,5})-(\d{1,5})$/);
    if (range) {
      const [a, b] = [Number(range[1]), Number(range[2])];
      for (let p = Math.min(a, b); p <= Math.max(a, b) && ports.size < max; p++) if (p >= 1 && p <= 65535) ports.add(p);
    } else if (/^\d{1,5}$/.test(piece)) {
      const p = Number(piece);
      if (p >= 1 && p <= 65535) ports.add(p);
    }
    if (ports.size >= max) break;
  }
  return [...ports].sort((a, b) => a - b);
}

export interface ProbeOutcome {
  state: "open" | "closed" | "filtered";
  ms: number;
}

export function probePort(ip: string, port: number, timeoutMs = 2000): Promise<ProbeOutcome> {
  return new Promise((resolve) => {
    const started = performance.now();
    const socket = net.connect({ host: ip, port });
    const finish = (state: ProbeOutcome["state"]) => {
      socket.destroy();
      resolve({ state, ms: Math.round((performance.now() - started) * 10) / 10 });
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => finish("open"));
    socket.once("timeout", () => finish("filtered"));
    socket.once("error", (error: NodeJS.ErrnoException) => finish(error.code === "ECONNREFUSED" ? "closed" : "filtered"));
  });
}

export async function scanPorts(
  target: string,
  ip: string,
  ports: number[],
  options: { timeoutMs?: number; concurrency?: number } = {},
): Promise<PortsResult> {
  const started = performance.now();
  const queue = [...ports];
  const results: PortResult[] = [];
  const workers = Array.from({ length: Math.min(options.concurrency ?? 16, ports.length || 1) }, async () => {
    for (let port = queue.shift(); port !== undefined; port = queue.shift()) {
      const outcome = await probePort(ip, port, options.timeoutMs ?? 2000);
      results.push({ port, state: outcome.state, service: SERVICES[port], ms: outcome.state === "filtered" ? undefined : outcome.ms });
    }
  });
  await Promise.all(workers);
  results.sort((a, b) => a.port - b.port);
  return { target, ip, ports: results, elapsedMs: Math.round(performance.now() - started) };
}

export async function tcpPing(
  target: string,
  ip: string,
  options: { port?: number; count?: number; timeoutMs?: number; intervalMs?: number; signal?: AbortSignal } = {},
): Promise<PingResult> {
  const port = options.port ?? 443;
  const count = Math.min(options.count ?? 4, 20);
  const samples: (number | null)[] = [];
  for (let i = 0; i < count; i++) {
    if (options.signal?.aborted) break;
    const outcome = await probePort(ip, port, options.timeoutMs ?? 2000);
    samples.push(outcome.state === "filtered" ? null : outcome.ms);
    if (i < count - 1) await new Promise((r) => setTimeout(r, options.intervalMs ?? 200));
  }
  const ok = samples.filter((s): s is number => s !== null);
  const avg = ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : undefined;
  let jitter: number | undefined;
  if (ok.length > 1) {
    let sum = 0;
    for (let i = 1; i < ok.length; i++) sum += Math.abs(ok[i] - ok[i - 1]);
    jitter = sum / (ok.length - 1);
  }
  const round = (n: number | undefined) => (n === undefined ? undefined : Math.round(n * 10) / 10);
  return {
    target,
    ip,
    port,
    sent: samples.length,
    received: ok.length,
    lossPct: samples.length ? Math.round(((samples.length - ok.length) / samples.length) * 100) : 0,
    minMs: round(ok.length ? Math.min(...ok) : undefined),
    avgMs: round(avg),
    maxMs: round(ok.length ? Math.max(...ok) : undefined),
    jitterMs: round(jitter),
    samples,
  };
}
