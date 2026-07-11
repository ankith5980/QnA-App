/**
 * In-memory sliding window rate limiter.
 *
 * Uses a Map of timestamp arrays keyed by identifier (IP or session).
 * Stale entries are automatically cleaned up every 5 minutes to prevent
 * memory leaks in long-running serverless instances.
 *
 * NOTE: This is per-process. On serverless platforms (Vercel), each
 * function instance has its own Map, so limits are approximate.
 * For strict global enforcement, use Redis or Supabase edge functions.
 */

interface RateLimitResult {
  allowed: boolean;
  /** Milliseconds until the next request would be allowed (only set when blocked) */
  retryAfterMs?: number;
  /** How many requests remain in the current window */
  remaining: number;
}

interface RateLimiterConfig {
  /** Maximum number of requests allowed in the window */
  maxRequests: number;
  /** Window duration in milliseconds */
  windowMs: number;
}

class SlidingWindowRateLimiter {
  private store = new Map<string, number[]>();
  private cleanupInterval: ReturnType<typeof setInterval>;

  constructor(private config: RateLimiterConfig) {
    // Clean up stale entries every 5 minutes
    this.cleanupInterval = setInterval(() => this.cleanup(), 5 * 60 * 1000);

    // Don't prevent Node from exiting
    if (this.cleanupInterval.unref) {
      this.cleanupInterval.unref();
    }
  }

  check(key: string): RateLimitResult {
    const now = Date.now();
    const windowStart = now - this.config.windowMs;

    // Get existing timestamps, filter to current window only
    const timestamps = (this.store.get(key) || []).filter(
      (t) => t > windowStart
    );

    if (timestamps.length >= this.config.maxRequests) {
      // Rate limited — calculate when the oldest request in the window expires
      const oldestInWindow = timestamps[0];
      const retryAfterMs = oldestInWindow + this.config.windowMs - now;

      // Update store with filtered timestamps
      this.store.set(key, timestamps);

      return {
        allowed: false,
        retryAfterMs: Math.max(retryAfterMs, 1000),
        remaining: 0,
      };
    }

    // Allowed — record this request
    timestamps.push(now);
    this.store.set(key, timestamps);

    return {
      allowed: true,
      remaining: this.config.maxRequests - timestamps.length,
    };
  }

  private cleanup() {
    const now = Date.now();
    const windowStart = now - this.config.windowMs;

    for (const [key, timestamps] of this.store.entries()) {
      const active = timestamps.filter((t) => t > windowStart);
      if (active.length === 0) {
        this.store.delete(key);
      } else {
        this.store.set(key, active);
      }
    }
  }

  destroy() {
    clearInterval(this.cleanupInterval);
    this.store.clear();
  }
}

// ─── Rate Limiter Instances ─────────────────────────────────────────────────

/** Per-IP: 5 requests per 60 seconds */
export const ipRateLimiter = new SlidingWindowRateLimiter({
  maxRequests: 5,
  windowMs: 60 * 1000,
});

/** Per-session: 30 requests per 60 seconds (across all users in a session) */
export const sessionRateLimiter = new SlidingWindowRateLimiter({
  maxRequests: 30,
  windowMs: 60 * 1000,
});

// ─── Helper ─────────────────────────────────────────────────────────────────

/**
 * Extract the client IP address from request headers.
 * Works with Vercel, Cloudflare, and standard proxies.
 */
export function getClientIp(request: Request): string {
  const headers = request.headers;

  // Vercel
  const xForwardedFor = headers.get("x-forwarded-for");
  if (xForwardedFor) {
    return xForwardedFor.split(",")[0].trim();
  }

  // Cloudflare
  const cfConnectingIp = headers.get("cf-connecting-ip");
  if (cfConnectingIp) {
    return cfConnectingIp;
  }

  // Standard
  const xRealIp = headers.get("x-real-ip");
  if (xRealIp) {
    return xRealIp;
  }

  return "unknown";
}
