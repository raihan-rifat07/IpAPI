import type {
  BatchResult,
  CidrResult,
  HealthResult,
  LookupResult,
  SelfPrivateResult,
  StatsResult,
} from "../types";

export class ApiError extends Error {
  readonly httpStatus: number;

  constructor(message: string, httpStatus: number) {
    super(message);
    this.httpStatus = httpStatus;
  }
}

async function getJson<T>(path: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { headers: { Accept: "application/json" } });
  } catch {
    throw new ApiError("Could not reach the API. Check that the server is running.", 0);
  }
  const body = (await res.json().catch(() => null)) as
    | { status?: boolean; error?: string }
    | null;
  if (!res.ok || !body || body.status === false) {
    throw new ApiError(body?.error || `Request failed with HTTP ${res.status}`, res.status);
  }
  return body as T;
}

export function lookupSelf(): Promise<LookupResult | SelfPrivateResult> {
  return getJson("/api/lookup/self");
}

export function lookupIp(ip: string): Promise<LookupResult> {
  return getJson(`/api/lookup/${encodeURIComponent(ip)}`);
}

export function batchLookup(ips: string[]): Promise<BatchResult> {
  return getJson(`/api/batch?ips=${encodeURIComponent(ips.join(","))}`);
}

export function calculateCidr(input: string): Promise<CidrResult> {
  return getJson(`/api/cidr?input=${encodeURIComponent(input)}`);
}

export function getStats(): Promise<StatsResult> {
  return getJson("/api/stats");
}

export function getHealth(): Promise<HealthResult> {
  return getJson("/api/health");
}

export interface StreamHandlers {
  onStep: (message: string) => void;
  onResult: (result: LookupResult) => void;
  onError: (message: string) => void;
}

/**
 * Live lookup over SSE (/api/stream/:ip): step events as each stage runs,
 * then one result event. Returns a cancel function.
 */
export function streamLookup(ip: string, handlers: StreamHandlers): () => void {
  const source = new EventSource(`/api/stream/${encodeURIComponent(ip)}`);
  let settled = false;

  const finish = () => {
    settled = true;
    source.close();
  };

  source.addEventListener("step", (event) => {
    try {
      const data = JSON.parse((event as MessageEvent).data) as { message?: string };
      if (data.message) handlers.onStep(data.message);
    } catch {
      // Ignore malformed step frames; the result event is what matters.
    }
  });

  source.addEventListener("result", (event) => {
    try {
      const data = JSON.parse((event as MessageEvent).data) as Omit<LookupResult, "status">;
      handlers.onResult({ status: true, ...data });
    } catch {
      handlers.onError("The lookup result could not be read.");
    }
    finish();
  });

  source.addEventListener("error", (event) => {
    if (settled) return;
    const raw = (event as MessageEvent).data as string | undefined;
    if (raw) {
      try {
        const data = JSON.parse(raw) as { message?: string };
        handlers.onError(data.message || "Lookup failed.");
        finish();
        return;
      } catch {
        // fall through to the generic message
      }
    }
    handlers.onError("The lookup stream ended before a result arrived.");
    finish();
  });

  return finish;
}
