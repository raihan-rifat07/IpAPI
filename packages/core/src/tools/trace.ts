import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { extractIPs } from "../net/ip";
import type { TraceHop } from "../types";

export class TraceUnavailable extends Error {
  constructor() {
    super("no traceroute binary is available on this host");
    this.name = "TraceUnavailable";
  }
}

export interface TraceOptions {
  maxHops?: number;
  timeoutSec?: number;
  queries?: number;
  signal?: AbortSignal;
}

export function parseTraceLine(line: string): TraceHop | null {
  const head = line.match(/^\s*(\d{1,2})[:\s?]/);
  if (!head) return null;
  const ttl = Number(head[1]);
  const rest = line.slice(head[0].length);
  const rtts: (number | null)[] = [];
  for (const token of rest.matchAll(/(\*)|<?(\d+(?:\.\d+)?)\s*ms/g)) {
    if (token[1]) rtts.push(null);
    else rtts.push(token[0].startsWith("<") ? 0.5 : Number(token[2]));
  }
  const ips = extractIPs(rest.replace(/\d+(?:\.\d+)?\s*ms/g, " "));
  const ip = ips[0];
  if (!ip && !rtts.length) return null;
  const valid = rtts.filter((r): r is number => r !== null);
  return {
    ttl,
    ip,
    rtts,
    avgMs: valid.length ? Math.round((valid.reduce((a, b) => a + b, 0) / valid.length) * 10) / 10 : undefined,
  };
}

function commandsFor(ip: string, options: TraceOptions): { cmd: string; args: string[] }[] {
  const hops = String(options.maxHops ?? 30);
  const wait = String(options.timeoutSec ?? 2);
  const queries = String(options.queries ?? 3);
  const v6 = ip.includes(":");
  if (process.platform === "win32") {
    return [{ cmd: "tracert", args: ["-d", "-h", hops, "-w", String(Number(wait) * 1000), ...(v6 ? ["-6"] : []), ip] }];
  }
  return [
    { cmd: "traceroute", args: ["-n", "-m", hops, "-w", wait, "-q", queries, ...(v6 ? ["-6"] : []), ip] },
    { cmd: "tracepath", args: ["-n", "-m", hops, ...(v6 ? ["-6"] : []), ip] },
  ];
}

export async function* traceRoute(ip: string, options: TraceOptions = {}): AsyncGenerator<TraceHop> {
  for (const { cmd, args } of commandsFor(ip, options)) {
    const child = spawn(cmd, args, { stdio: ["ignore", "pipe", "ignore"] });
    const spawned = await new Promise<boolean>((resolve) => {
      child.once("spawn", () => resolve(true));
      child.once("error", () => resolve(false));
    });
    if (!spawned) continue;
    const abort = () => child.kill("SIGTERM");
    options.signal?.addEventListener("abort", abort, { once: true });
    const lines = createInterface({ input: child.stdout! });
    const seen = new Set<number>();
    try {
      for await (const line of lines) {
        const hop = parseTraceLine(line);
        if (!hop || seen.has(hop.ttl)) continue;
        seen.add(hop.ttl);
        yield hop;
        if (hop.ip === ip) break;
      }
    } finally {
      options.signal?.removeEventListener("abort", abort);
      child.kill("SIGTERM");
    }
    return;
  }
  throw new TraceUnavailable();
}
