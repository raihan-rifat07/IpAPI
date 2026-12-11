import type { Engine } from "./engine";
import { normalizeIP } from "./net/ip";
import type { LookupResult } from "./types";

export type GuardSignal = "vpn" | "proxy" | "tor" | "hosting" | "abuser";

export interface GuardOptions {
  block?: GuardSignal[];
  minScore?: number;
  allow?: string[];
  mode?: "block" | "flag";
}

export interface GuardVerdict {
  ip: string;
  blocked: boolean;
  reasons: string[];
  result?: LookupResult;
}

export function createGuard(engine: Engine, options: GuardOptions = {}) {
  const signals = options.block ?? ["tor", "proxy", "abuser"];
  const allow = new Set((options.allow ?? []).map((ip) => normalizeIP(ip) ?? ip));
  return async function check(ip: string): Promise<GuardVerdict> {
    const normalized = normalizeIP(ip) ?? ip;
    if (allow.has(normalized)) return { ip: normalized, blocked: false, reasons: [] };
    const result = await engine.lookup(normalized, { strategy: "local", intel: false });
    const reasons = signals.filter((s) => result.security[s] === true);
    if (options.minScore !== undefined && result.security.score >= options.minScore) reasons.push("score" as GuardSignal);
    return { ip: normalized, blocked: reasons.length > 0, reasons, result };
  };
}

interface HonoLikeContext {
  req: { header(name: string): string | undefined };
  json(body: unknown, status?: number): Response;
  set(key: string, value: unknown): void;
}

export function honoGuard(engine: Engine, options: GuardOptions & { header?: string } = {}) {
  const check = createGuard(engine, options);
  const header = options.header ?? "x-forwarded-for";
  return async (c: HonoLikeContext, next: () => Promise<void>): Promise<Response | void> => {
    const ip = c.req.header(header)?.split(",")[0]?.trim();
    if (!ip) return next();
    const verdict = await check(ip);
    c.set("ipVerdict", verdict);
    if (verdict.blocked && options.mode !== "flag") return c.json({ error: "forbidden", reasons: verdict.reasons }, 403);
    return next();
  };
}

interface ExpressLikeRequest {
  headers: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
  ipVerdict?: GuardVerdict;
}

interface ExpressLikeResponse {
  status(code: number): ExpressLikeResponse;
  json(body: unknown): unknown;
}

export function expressGuard(engine: Engine, options: GuardOptions & { header?: string } = {}) {
  const check = createGuard(engine, options);
  const header = options.header ?? "x-forwarded-for";
  return async (req: ExpressLikeRequest, res: ExpressLikeResponse, next: (error?: unknown) => void): Promise<void> => {
    try {
      const raw = req.headers[header];
      const ip = (Array.isArray(raw) ? raw[0] : raw)?.split(",")[0]?.trim() ?? req.socket?.remoteAddress;
      if (!ip) return next();
      const verdict = await check(ip);
      req.ipVerdict = verdict;
      if (verdict.blocked && options.mode !== "flag") {
        res.status(403).json({ error: "forbidden", reasons: verdict.reasons });
        return;
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}
