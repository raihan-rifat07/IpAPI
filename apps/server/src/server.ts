import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { serve } from "@hono/node-server";
import { configFromEnv, createEngine, defaultDataDir, type Engine, type EngineConfig } from "@tracker/core";
import { createApp } from "./app";
import { parseTrust, type TrustMode } from "./clientip";
import { resolveWebDir } from "./static";

export interface ServerOptions {
  port?: number;
  host?: string;
  fallbackToRandomPort?: boolean;
  engine?: EngineConfig;
  engineInstance?: Engine;
  webDir?: string | false;
  trustProxy?: TrustMode;
  rateLimit?: number;
  corsOrigin?: string;
  env?: Record<string, string | undefined>;
}

export interface RunningServer {
  url: string;
  port: number;
  host: string;
  engine: Engine;
  webDir?: string;
  close(): Promise<void>;
}

function listen(fetch: (request: Request) => Response | Promise<Response>, port: number, hostname: string): Promise<{ server: Server; port: number }> {
  return new Promise((resolve, reject) => {
    const server = serve({ fetch, port, hostname }) as Server;
    server.once("error", reject);
    server.once("listening", () => {
      server.off("error", reject);
      resolve({ server, port: (server.address() as AddressInfo).port });
    });
  });
}

export async function startServer(options: ServerOptions = {}): Promise<RunningServer> {
  const env = options.env ?? process.env;
  const engine = options.engineInstance ?? createEngine(configFromEnv(env, { dataDir: defaultDataDir(env), ...options.engine }));
  const webDir = options.webDir === false ? undefined : resolveWebDir(options.webDir);
  const rate = Number(env.TRACKER_RATE_LIMIT);
  const app = createApp(engine, {
    trustProxy: options.trustProxy ?? parseTrust(env.TRACKER_TRUST_PROXY, env.VERCEL ? "any" : "none"),
    rateLimit: options.rateLimit ?? (env.TRACKER_RATE_LIMIT !== undefined && Number.isFinite(rate) ? rate : undefined),
    corsOrigin: options.corsOrigin ?? env.TRACKER_CORS_ORIGIN,
    webDir,
  });
  const host = options.host ?? env.HOST ?? "127.0.0.1";
  const wanted = options.port ?? Number(env.PORT ?? 8787);
  let bound: Awaited<ReturnType<typeof listen>>;
  try {
    bound = await listen(app.fetch, wanted, host);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EADDRINUSE" && options.fallbackToRandomPort) bound = await listen(app.fetch, 0, host);
    else throw error;
  }
  const shown = host === "0.0.0.0" || host === "::" ? "localhost" : host;
  return {
    url: `http://${shown}:${bound.port}`,
    port: bound.port,
    host,
    engine,
    webDir,
    close: () =>
      new Promise<void>((resolve) => {
        engine.close();
        bound.server.close(() => resolve());
        bound.server.closeAllConnections?.();
      }),
  };
}
