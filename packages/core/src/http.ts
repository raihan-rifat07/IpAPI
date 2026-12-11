const USER_AGENT = "Tracker/1.0 (+https://github.com/raihan-rifat07/IpAPI)";

export class HttpError extends Error {
  constructor(
    public status: number,
    public url: string,
    message?: string,
  ) {
    super(message ?? `HTTP ${status}`);
    this.name = "HttpError";
  }
}

export interface FetchOptions {
  timeoutMs?: number;
  headers?: Record<string, string>;
  method?: string;
  body?: string;
  signal?: AbortSignal;
  maxBytes?: number;
}

function signalFor(options: FetchOptions): AbortSignal {
  const timeout = AbortSignal.timeout(options.timeoutMs ?? 6000);
  return options.signal ? AbortSignal.any([timeout, options.signal]) : timeout;
}

export async function fetchText(url: string, options: FetchOptions = {}): Promise<string> {
  const response = await fetch(url, {
    method: options.method ?? "GET",
    body: options.body,
    headers: { "user-agent": USER_AGENT, accept: "*/*", ...options.headers },
    signal: signalFor(options),
    redirect: "follow",
  });
  if (!response.ok) throw new HttpError(response.status, url, `HTTP ${response.status} from ${new URL(url).host}`);
  const text = await response.text();
  if (options.maxBytes && text.length > options.maxBytes) throw new Error("response too large");
  return text;
}

export async function fetchJson<T = any>(url: string, options: FetchOptions = {}): Promise<T> {
  const text = await fetchText(url, { ...options, headers: { accept: "application/json", ...options.headers } });
  return JSON.parse(text) as T;
}

export function describeError(error: unknown): string {
  if (error instanceof HttpError) return error.message;
  if (error instanceof Error) {
    if (error.name === "TimeoutError" || error.name === "AbortError") return "timed out";
    const cause = (error as { cause?: { code?: string; message?: string } }).cause;
    if (cause?.code) return `network error (${cause.code})`;
    if (cause?.message) return cause.message;
    return error.message;
  }
  return String(error);
}

export function withTimeout<T>(promise: Promise<T>, ms: number, label = "operation"): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}
