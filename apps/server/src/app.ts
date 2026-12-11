import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import { streamSSE } from "hono/streaming";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import {
  COMMON_PORTS,
  DNS_TYPES,
  ENDPOINTS,
  InputError,
  NAME,
  ProbeBlocked,
  TraceUnavailable,
  VERSION,
  cidrInfo,
  convertIP,
  describeError,
  parsePortSpec,
  type Engine,
  type LookupOptions,
  type LookupResult,
} from "@tracker/core";
import { clientIp, type TrustMode } from "./clientip";
import { rateLimit } from "./ratelimit";
import { renderMapPng } from "./mapimage";
import { createStatic, type StaticSite } from "./static";
import { TEXT_FIELDS } from "./text";

export interface AppOptions {
  trustProxy?: TrustMode;
  rateLimit?: number;
  corsOrigin?: string;
  webDir?: string;
  maxBatch?: number;
}

const WEIGHTS: [RegExp, number][] = [
  [/^\/api\/ip\/[^/]+\/(ports|trace)$/, 5],
  [/^\/api\/batch$/, 5],
  [/^\/api\/ip\/[^/]+\/(compare|ping|blocklist|map)$/, 3],
  [/^\/api\/(whois|email|asn)/, 2],
];

function costOf(path: string): number {
  for (const [pattern, weight] of WEIGHTS) if (pattern.test(path)) return weight;
  return 1;
}

function failure(error: unknown): { status: ContentfulStatusCode; message: string } {
  if (error instanceof InputError) return { status: 400, message: error.message };
  if (error instanceof ProbeBlocked) return { status: 403, message: error.message };
  if (error instanceof TraceUnavailable) return { status: 501, message: error.message };
  return { status: 502, message: describeError(error) };
}

function acceptLanguage(c: Context): string | undefined {
  const header = c.req.header("accept-language");
  const first = header?.split(",")[0]?.split(";")[0]?.trim();
  return first || undefined;
}

function lookupOptions(c: Context): LookupOptions {
  const q = c.req.query();
  const strategy = q.strategy === "local" || q.strategy === "fallback" || q.strategy === "merge" ? q.strategy : undefined;
  return {
    lang: q.lang || acceptLanguage(c),
    strategy,
    providers: q.providers ? q.providers.split(",").map((s) => s.trim()).filter(Boolean) : undefined,
    intel: q.intel === "0" || q.intel === "false" ? false : undefined,
    fresh: q.fresh === "1" || q.fresh === "true" ? true : undefined,
    signal: c.req.raw.signal,
  };
}

function param(c: Context, name: string): string {
  return c.req.param(name) ?? "";
}

function wantsHtml(c: Context): boolean {
  return (c.req.header("accept") ?? "").includes("text/html");
}

export function createApp(engine: Engine, options: AppOptions = {}): Hono {
  const trust = options.trustProxy ?? "none";
  const app = new Hono();
  const site: StaticSite | undefined = options.webDir ? createStatic(options.webDir) : undefined;
  const limit = options.rateLimit ?? 120;
  const maxBatch = options.maxBatch ?? 100;
  const who = (c: Context) => clientIp(c, trust);

  app.use("*", secureHeaders({ crossOriginResourcePolicy: "cross-origin", contentSecurityPolicy: undefined }));
  app.use(
    "*",
    cors({
      origin: options.corsOrigin ?? "*",
      allowMethods: ["GET", "POST", "OPTIONS"],
      exposeHeaders: ["X-RateLimit-Limit", "X-RateLimit-Remaining", "X-RateLimit-Reset", "Retry-After"],
      maxAge: 86400,
    }),
  );
  if (limit > 0) {
    const limiter = rateLimit({ limit, windowMs: 60_000, key: (c) => who(c) ?? "unknown", cost: (c) => costOf(c.req.path) });
    app.use("/api/*", limiter);
    for (const field of Object.keys(TEXT_FIELDS)) app.use(`/${field}`, limiter);
  }

  app.onError((error, c) => {
    const { status, message } = failure(error);
    if (status >= 500 && !(error instanceof Error && error.name === "TimeoutError")) console.error(error);
    return c.json({ error: message }, status);
  });

  const guarded = <T>(run: (c: Context) => Promise<T>) => async (c: Context) => c.json(await run(c) as object);

  const streamResult = (c: Context, run: (options: LookupOptions) => Promise<LookupResult>) =>
    streamSSE(c, async (stream) => {
      const controller = new AbortController();
      stream.onAbort(() => controller.abort());
      const base = lookupOptions(c);
      try {
        const result = await run({
          ...base,
          signal: controller.signal,
          onStep: (step) => {
            void stream.writeSSE({ event: "step", data: JSON.stringify(step) });
          },
        });
        await stream.writeSSE({ event: "result", data: JSON.stringify(result) });
      } catch (error) {
        await stream.writeSSE({ event: "error", data: JSON.stringify({ error: failure(error).message }) });
      }
    });

  app.get("/api/health", (c) => c.json({ ok: true, name: NAME, version: VERSION, uptimeSec: engine.stats().uptimeSec, database: engine.stats().database }));
  app.get("/api/endpoints", (c) => c.json(ENDPOINTS));
  app.get("/api/me", guarded((c) => engine.me(who(c), lookupOptions(c))));
  app.get("/api/me/stream", (c) => streamResult(c, (o) => engine.me(who(c), o)));
  app.get("/api/ip/:target/stream", (c) => streamResult(c, (o) => engine.lookup(param(c, "target"), o)));
  app.get("/api/ip/:target", guarded((c) => engine.lookup(param(c, "target"), lookupOptions(c))));
  app.get("/api/ip/:target/compare", guarded((c) => engine.compare(param(c, "target"), { lang: lookupOptions(c).lang, providers: lookupOptions(c).providers })));
  app.get("/api/ip/:ip/intel", guarded((c) => engine.intel(param(c, "ip"))));
  app.get(
    "/api/dns/:host",
    guarded((c) => {
      const types = c.req.query("type")?.split(",").map((t) => t.trim().toUpperCase()).filter(Boolean);
      const invalid = types?.find((t) => !(DNS_TYPES as readonly string[]).includes(t) && t !== "PTR");
      if (invalid) throw new InputError(`Unsupported record type ${invalid.slice(0, 12)}.`);
      return engine.dns(param(c, "host"), types);
    }),
  );
  app.get("/api/whois/:target", guarded((c) => engine.whois(param(c, "target"))));
  app.get("/api/asn/:asn", guarded((c) => engine.asn(param(c, "asn"))));
  app.get("/api/ip/:target/blocklist", guarded((c) => engine.blocklist(param(c, "target"))));
  const cidr = guarded(async (c) => {
    const raw = c.req.path.replace(/^\/api\/cidr\/?/, "");
    const result = cidrInfo(raw ? decodeURIComponent(raw) : (c.req.query("q") ?? ""));
    if (!result) throw new InputError("Enter a CIDR such as 10.0.0.0/22 or 2001:db8::/48.");
    return result;
  });
  app.get("/api/cidr", cidr);
  app.get("/api/cidr/*", cidr);
  app.get(
    "/api/ip/:ip/convert",
    guarded(async (c) => {
      const result = convertIP(param(c, "ip"));
      if (!result) throw new InputError("Enter a valid IPv4 or IPv6 address.");
      return result;
    }),
  );
  app.get(
    "/api/ip/:target/ports",
    guarded((c) => {
      const spec = c.req.query("ports");
      const ports = spec ? parsePortSpec(spec, 20) : COMMON_PORTS.slice(0, 20);
      if (!ports.length) throw new InputError("Give at least one valid port between 1 and 65535.");
      return engine.ports(param(c, "target"), ports);
    }),
  );
  app.get(
    "/api/ip/:target/ping",
    guarded((c) => {
      const port = Number(c.req.query("port") ?? 443);
      const count = Math.min(10, Math.max(1, Number(c.req.query("count") ?? 4)));
      if (!Number.isInteger(port) || port < 1 || port > 65535) throw new InputError("Port must be between 1 and 65535.");
      return engine.ping(param(c, "target"), { port, count });
    }),
  );
  app.get("/api/ip/:target/trace", (c) =>
    streamSSE(c, async (stream) => {
      const controller = new AbortController();
      stream.onAbort(() => controller.abort());
      try {
        for await (const hop of engine.trace(param(c, "target"), { signal: controller.signal })) {
          await stream.writeSSE({ event: "hop", data: JSON.stringify(hop) });
        }
        await stream.writeSSE({ event: "done", data: "{}" });
      } catch (error) {
        await stream.writeSSE({ event: "error", data: JSON.stringify({ error: failure(error).message }) });
      }
    }),
  );
  app.post(
    "/api/batch",
    bodyLimit({ maxSize: 256 * 1024, onError: (c) => c.json({ error: "Request body too large." }, 413) }),
    guarded(async (c) => {
      const body = await c.req.json().catch(() => null);
      const targets: unknown = Array.isArray(body) ? body : body?.targets;
      if (!Array.isArray(targets) || !targets.length) throw new InputError("Send a JSON array of targets or { targets: [...] }.");
      if (targets.length > maxBatch) throw new InputError(`A batch can hold at most ${maxBatch} targets.`);
      const list = targets.map((t) => String(t).trim()).filter(Boolean);
      const o = lookupOptions(c);
      const meta = !Array.isArray(body) && body ? body : {};
      const results = await engine.batch(list, {
        ...o,
        lang: typeof meta.lang === "string" ? meta.lang : o.lang,
        strategy: meta.strategy === "local" || meta.strategy === "fallback" || meta.strategy === "merge" ? meta.strategy : o.strategy,
        intel: meta.intel === false ? false : o.intel,
        concurrency: 6,
      });
      return { count: results.length, results };
    }),
  );
  app.post(
    "/api/email",
    bodyLimit({ maxSize: 512 * 1024, onError: (c) => c.json({ error: "Request body too large." }, 413) }),
    guarded(async (c) => {
      const type = c.req.header("content-type") ?? "";
      const raw = type.includes("json") ? String((await c.req.json().catch(() => ({})))?.raw ?? "") : await c.req.text();
      return engine.email(raw);
    }),
  );
  const sendMap = (c: Context, lat: number, lng: number, fallbackZoom: number) => {
    const q = c.req.query();
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new InputError("Coordinates must look like 23.7086,90.4017.");
    const zoom = Math.min(24, Math.max(1, Number(q.zoom) || fallbackZoom));
    const width = Math.min(1600, Math.max(240, Math.round(Number(q.w) || 960)));
    const height = Math.min(1000, Math.max(160, Math.round(Number(q.h) || width * 0.55)));
    const extra = (q.pins ?? "")
      .split(";")
      .map((pair) => pair.split(",").map(Number))
      .filter((p) => p.length === 2 && p.every(Number.isFinite) && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180)
      .slice(0, 20)
      .map(([plat, plng]) => ({ lat: plat, lng: plng }));
    const body = renderMapPng({ lat, lng, zoom, width, height, pins: [{ lat, lng }, ...extra] });
    return c.body(new Uint8Array(body), 200, { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" });
  };
  app.get("/api/map", async (c) => {
    const ip = c.req.query("ip");
    if (ip) {
      const { latitude, longitude, precision } = (await engine.lookup(ip, { ...lookupOptions(c), intel: false })).location;
      if (latitude === undefined || longitude === undefined) throw new InputError("No coordinates are available for this address.");
      return sendMap(c, latitude, longitude, precision === "city" ? 9 : precision === "region" ? 6 : 4);
    }
    return sendMap(c, Number(c.req.query("lat")), Number(c.req.query("lng")), 4);
  });
  app.get("/api/map/:coords", (c) => {
    const [lat, lng] = param(c, "coords").replace(/\.png$/i, "").split(",").map(Number);
    return sendMap(c, lat, lng, 4);
  });
  app.get("/api/ip/:target/map", async (c) => {
    const result = await engine.lookup(param(c, "target"), { ...lookupOptions(c), intel: false });
    const { latitude, longitude, precision } = result.location;
    if (latitude === undefined || longitude === undefined) throw new InputError("No coordinates are available for this address.");
    return sendMap(c, latitude, longitude, precision === "city" ? 9 : precision === "region" ? 6 : 4);
  });
  app.get("/api/providers", (c) => c.json(engine.providers()));
  app.get("/api/feeds", (c) => c.json(engine.feeds()));
  app.get("/api/stats", (c) => c.json(engine.stats()));
  app.all("/api/*", (c) => (c.req.path === "/api" && site ? site.index(c) : c.json({ error: "Not found." }, 404)));


  app.get("/json", guarded((c) => engine.me(who(c), lookupOptions(c))));

  const textRoute = async (c: Context, field: string) => {
    const target = c.req.query("ip");
    if (field === "ip" && !target) return c.text(`${who(c) ?? ""}\n`);
    const result = target ? await engine.lookup(target, { ...lookupOptions(c), intel: field === "hostname" }) : await engine.me(who(c), { ...lookupOptions(c), intel: field === "hostname" });
    return c.text(`${TEXT_FIELDS[field](result) ?? ""}\n`);
  };
  for (const field of Object.keys(TEXT_FIELDS)) app.get(`/${field}`, (c) => textRoute(c, field));

  app.get("/", (c) => (site && wantsHtml(c) ? site.index(c) : textRoute(c, "ip")));

  app.get("*", (c) => {
    if (site) {
      const file = site.serve(c, c.req.path);
      if (file) return file;
      if (wantsHtml(c) && !/^\/(assets\/|[^/]+\.[a-z0-9]{2,6}$)/i.test(c.req.path)) return site.index(c);
    }
    return c.text("Not found\n", 404);
  });

  return app;
}
