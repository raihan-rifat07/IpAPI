import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import type { Context } from "hono";

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".map": "application/json; charset=utf-8",
};

const COMPRESSIBLE = new Set([".html", ".js", ".mjs", ".css", ".json", ".webmanifest", ".svg", ".txt", ".xml", ".map"]);

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://tile.openstreetmap.org",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-src https://www.openstreetmap.org",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

interface Entry {
  body: Buffer;
  gzip?: Buffer;
  type: string;
  mtimeMs: number;
}

export function resolveWebDir(explicit?: string): string | undefined {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [explicit, process.env.TRACKER_WEB_DIR, join(here, "../../web/dist"), join(here, "../web/dist"), join(process.cwd(), "apps/web/dist")];
  for (const candidate of candidates) {
    if (candidate && existsSync(join(candidate, "index.html"))) return resolve(candidate);
  }
  return undefined;
}

export interface StaticSite {
  dir: string;
  serve(c: Context, pathname: string): Response | undefined;
  index(c: Context): Response;
}

export function createStatic(dir: string): StaticSite {
  const root = resolve(dir);
  const cache = new Map<string, Entry>();

  function load(file: string): Entry | undefined {
    const stat = statSync(file, { throwIfNoEntry: false });
    if (!stat?.isFile()) return undefined;
    const cached = cache.get(file);
    if (cached && cached.mtimeMs === stat.mtimeMs) return cached;
    const ext = extname(file).toLowerCase();
    const body = readFileSync(file);
    const entry: Entry = {
      body,
      type: MIME[ext] ?? "application/octet-stream",
      mtimeMs: stat.mtimeMs,
      gzip: COMPRESSIBLE.has(ext) && body.length > 1024 ? gzipSync(body, { level: 9 }) : undefined,
    };
    cache.set(file, entry);
    return entry;
  }

  function respond(c: Context, entry: Entry, immutable: boolean, html: boolean): Response {
    const useGzip = entry.gzip && /\bgzip\b/.test(c.req.header("accept-encoding") ?? "");
    const headers: Record<string, string> = {
      "Content-Type": entry.type,
      "Cache-Control": immutable ? "public, max-age=31536000, immutable" : "no-cache",
      Vary: "Accept-Encoding",
    };
    if (html) headers["Content-Security-Policy"] = CSP;
    if (useGzip) headers["Content-Encoding"] = "gzip";
    const payload = useGzip ? entry.gzip! : entry.body;
    return new Response(new Uint8Array(payload), { headers });
  }

  return {
    dir: root,
    serve(c, pathname) {
      let decoded: string;
      try {
        decoded = decodeURIComponent(pathname);
      } catch {
        return undefined;
      }
      const target = resolve(root, `.${normalize(`/${decoded}`)}`);
      if (target !== root && !target.startsWith(root + sep)) return undefined;
      const entry = load(target);
      if (!entry) return undefined;
      return respond(c, entry, pathname.startsWith("/assets/"), extname(target) === ".html");
    },
    index(c) {
      const entry = load(join(root, "index.html"))!;
      return respond(c, entry, false, true);
    },
  };
}
