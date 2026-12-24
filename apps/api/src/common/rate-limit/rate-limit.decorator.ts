import { SetMetadata } from "@nestjs/common";

export interface RateLimitOptions {
  /** Requests allowed per window. */
  limit: number;
  /** Window length in milliseconds. */
  ttl: number;
}

export const RATE_LIMIT = Symbol("rate-limit");
export const SKIP_RATE_LIMIT = Symbol("skip-rate-limit");

/** Overrides the default limit for one route (or every route of a controller). */
export const RateLimit = (options: RateLimitOptions) => SetMetadata(RATE_LIMIT, options);

/** Exempts a route or controller from rate limiting (health checks). */
export const SkipRateLimit = () => SetMetadata(SKIP_RATE_LIMIT, true);
