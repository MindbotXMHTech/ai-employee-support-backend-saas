/** Pure sliding-window rate limit step — testable without module-level Map state. */

export type RateLimitBucket = { hits: number[] };

export type RateLimitConsumeResult =
  | { ok: true; bucket: RateLimitBucket }
  | { ok: false; bucket: RateLimitBucket; retryAfterSec: number };

export function consumeRateLimit(
  existing: RateLimitBucket | undefined,
  max: number,
  windowMs: number,
  now: number,
): RateLimitConsumeResult {
  const hits = (existing?.hits ?? [])
    .filter((hit) => now - hit <= windowMs)
    .sort((left, right) => left - right);
  const oldest = hits[0];
  if (oldest !== undefined && hits.length >= max) {
    return {
      ok: false,
      bucket: { hits },
      retryAfterSec: Math.max(1, Math.ceil((oldest + windowMs + 1 - now) / 1000)),
    };
  }
  const next = [...hits, now].sort((left, right) => left - right);
  return { ok: true, bucket: { hits: next } };
}

export type PartnerAddressPlatform = "vercel" | "untrusted";

const PLATFORM_ADDRESS_HEADER = "x-vercel-forwarded-for";

export function partnerRateLimitAddress(
  headers: { get(name: string): string | null },
  platform: PartnerAddressPlatform,
): string | null {
  if (platform !== "vercel") return null;
  const first = headers.get(PLATFORM_ADDRESS_HEADER)?.split(",")[0]?.trim() ?? "";
  return first || null;
}

export function buildPartnerRateLimitKeys(input: {
  ip: string | null | undefined;
  companyCode?: string | null;
}): { ipKey: string; companyCodeKey: string | null } {
  const ip = input.ip?.trim() || "unknown";
  const code = input.companyCode?.trim().toUpperCase() ?? "";
  return {
    ipKey: `partner:ip:${ip}`,
    companyCodeKey: code ? `partner:code:${code}` : null,
  };
}

export const PARTNER_RATE_LIMIT_WINDOW_MS = 60_000;
export const PARTNER_RATE_LIMIT_MAX_PER_IP = 30;
export const PARTNER_RATE_LIMIT_MAX_PER_COMPANY_CODE = 10;
