export class ProjectRateLimiter {
  private windows = new Map<string, number[]>();
  private readonly limit: number;
  private readonly windowMs: number;

  constructor(limit = 120, windowMs = 60_000) {
    this.limit = limit;
    this.windowMs = windowMs;
  }

  check(slug: string): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
    const now = Date.now();
    const cutoff = now - this.windowMs;
    const timestamps = (this.windows.get(slug) ?? []).filter((ts) => ts > cutoff);

    if (timestamps.length >= this.limit) {
      const oldest = timestamps[0] ?? now;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      this.windows.set(slug, timestamps);
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }

    timestamps.push(now);
    this.windows.set(slug, timestamps);
    return {
      allowed: true,
      remaining: Math.max(0, this.limit - timestamps.length),
      retryAfterSeconds: 0,
    };
  }
}
