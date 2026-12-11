import type { Context, MiddlewareHandler } from "hono";

export interface RateLimitOptions {
  limit: number;
  windowMs: number;
  key: (c: Context) => string;
  cost?: (c: Context) => number;
}

interface Bucket {
  count: number;
  reset: number;
}

export function rateLimit(options: RateLimitOptions): MiddlewareHandler {
  const buckets = new Map<string, Bucket>();
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [key, bucket] of buckets) if (bucket.reset <= now) buckets.delete(key);
  }, options.windowMs);
  sweep.unref?.();

  return async (c, next) => {
    const now = Date.now();
    const key = options.key(c);
    let bucket = buckets.get(key);
    if (!bucket || bucket.reset <= now) {
      if (buckets.size >= 50_000) buckets.clear();
      bucket = { count: 0, reset: now + options.windowMs };
      buckets.set(key, bucket);
    }
    bucket.count += options.cost?.(c) ?? 1;
    c.header("X-RateLimit-Limit", String(options.limit));
    c.header("X-RateLimit-Remaining", String(Math.max(0, options.limit - bucket.count)));
    c.header("X-RateLimit-Reset", String(Math.ceil(bucket.reset / 1000)));
    if (bucket.count > options.limit) {
      c.header("Retry-After", String(Math.max(1, Math.ceil((bucket.reset - now) / 1000))));
      return c.json({ error: "Rate limit exceeded. Try again shortly." }, 429);
    }
    await next();
  };
}
