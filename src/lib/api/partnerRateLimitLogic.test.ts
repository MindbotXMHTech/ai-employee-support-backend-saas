import { describe, expect, it } from "vitest";
import {
  buildPartnerRateLimitKeys,
  consumeRateLimit,
  partnerRateLimitAddress,
  PARTNER_RATE_LIMIT_MAX_PER_COMPANY_CODE,
  PARTNER_RATE_LIMIT_MAX_PER_IP,
  PARTNER_RATE_LIMIT_WINDOW_MS,
} from "./partnerRateLimitLogic";
import {
  checkPartnerProvisionRateLimit,
  resetPartnerProvisionRateLimitsForTests,
} from "./partnerRateLimit";

describe("consumeRateLimit", () => {
  const windowMs = PARTNER_RATE_LIMIT_WINDOW_MS;
  const max = 3;

  it("creates a new bucket when none exists", () => {
    const result = consumeRateLimit(undefined, max, windowMs, 1000);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.bucket).toEqual({ count: 1, resetAt: 1000 + windowMs });
    }
  });

  it("creates a new bucket when window expired", () => {
    const result = consumeRateLimit({ count: 3, resetAt: 500 }, max, windowMs, 1000);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.bucket.count).toBe(1);
      expect(result.bucket.resetAt).toBe(1000 + windowMs);
    }
  });

  it("increments count within window", () => {
    const first = consumeRateLimit(undefined, max, windowMs, 1000);
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    const second = consumeRateLimit(first.bucket, max, windowMs, 1100);
    expect(second.ok).toBe(true);
    if (second.ok) {
      expect(second.bucket.count).toBe(2);
      expect(second.bucket.resetAt).toBe(first.bucket.resetAt);
    }
  });

  it("rejects when max exceeded", () => {
    const result = consumeRateLimit({ count: 3, resetAt: 5000 }, max, windowMs, 1000);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.retryAfterSec).toBe(4);
    }
  });
});

describe("consumeRateLimit rolling span", () => {
  const windowMs = PARTNER_RATE_LIMIT_WINDOW_MS;

  function acceptedAt(max: number, times: number[]): number[] {
    let bucket: Parameters<typeof consumeRateLimit>[0];
    const accepted: number[] = [];
    for (const now of times) {
      const result = consumeRateLimit(bucket, max, windowMs, now);
      bucket = result.bucket;
      if (result.ok) accepted.push(now);
    }
    return accepted;
  }

  function assertSpanCap(accepted: number[], max: number): void {
    for (const start of accepted) {
      const count = accepted.filter((time) => time >= start && time <= start + windowMs).length;
      expect(count).toBeLessThanOrEqual(max);
    }
  }

  it("keeps one company code at 10 accepts in any 60 second span across the reset", () => {
    const max = PARTNER_RATE_LIMIT_MAX_PER_COMPANY_CODE;
    const times = [0, ...Array(9).fill(59_999), ...Array(10).fill(60_000)];
    const accepted = acceptedAt(max, times);

    expect(accepted.filter((time) => time === 60_000).length).toBe(0);
    assertSpanCap(accepted, max);
  });

  it("keeps one address at 30 accepts in any 60 second span across the reset", () => {
    const max = PARTNER_RATE_LIMIT_MAX_PER_IP;
    const times = [1_000, ...Array(29).fill(60_999), ...Array(30).fill(61_000)];
    const accepted = acceptedAt(max, times);

    expect(accepted.filter((time) => time === 61_000).length).toBe(0);
    assertSpanCap(accepted, max);
  });
});

describe("partnerRateLimitAddress", () => {
  const clientHeaders = {
    "x-forwarded-for": "203.0.113.1, 10.1.1.1",
    "x-real-ip": "198.51.100.8",
    "x-vercel-forwarded-for": " 203.0.113.10 , 10.0.0.1 ",
  };

  it("returns null for every client forwarding header when the process is not Vercel", () => {
    expect(partnerRateLimitAddress(new Headers(clientHeaders), "untrusted")).toBeNull();
  });

  it("uses the first platform hop on Vercel and ignores X-Forwarded-For and X-Real-IP", () => {
    expect(partnerRateLimitAddress(new Headers(clientHeaders), "vercel")).toBe("203.0.113.10");
  });

  it("returns null on Vercel when the platform header is absent", () => {
    expect(
      partnerRateLimitAddress(
        new Headers({
          "x-forwarded-for": "203.0.113.1",
          "x-real-ip": "198.51.100.8",
        }),
        "vercel",
      ),
    ).toBeNull();
  });
});

describe("buildPartnerRateLimitKeys", () => {
  it("normalizes ip and company code keys", () => {
    expect(
      buildPartnerRateLimitKeys({ ip: " 1.2.3.4 ", companyCode: "  acme01 " }),
    ).toEqual({
      ipKey: "partner:ip:1.2.3.4",
      companyCodeKey: "partner:code:ACME01",
    });
  });

  it("uses unknown ip and null company key when empty", () => {
    expect(buildPartnerRateLimitKeys({ ip: null, companyCode: "  " })).toEqual({
      ipKey: "partner:ip:unknown",
      companyCodeKey: null,
    });
  });
});

describe("checkPartnerProvisionRateLimit", () => {
  it("allows requests under per-ip and per-code limits", () => {
    resetPartnerProvisionRateLimitsForTests();
    for (let i = 0; i < PARTNER_RATE_LIMIT_MAX_PER_COMPANY_CODE; i++) {
      expect(
        checkPartnerProvisionRateLimit({ ip: "10.0.0.1", companyCode: "ACME01" }),
      ).toEqual({ ok: true });
    }
  });

  it("rate limits by company code after max per code", () => {
    resetPartnerProvisionRateLimitsForTests();
    for (let i = 0; i < PARTNER_RATE_LIMIT_MAX_PER_COMPANY_CODE; i++) {
      checkPartnerProvisionRateLimit({ ip: `10.0.0.${i}`, companyCode: "ACME01" });
    }
    const blocked = checkPartnerProvisionRateLimit({ ip: "10.0.0.99", companyCode: "ACME01" });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.retryAfterSec).toBeGreaterThan(0);
    }
  });

  it("rate limits by ip across different company codes", () => {
    resetPartnerProvisionRateLimitsForTests();
    for (let i = 0; i < PARTNER_RATE_LIMIT_MAX_PER_IP; i++) {
      expect(
        checkPartnerProvisionRateLimit({ ip: "203.0.113.1", companyCode: `CODE${i}` }),
      ).toEqual({ ok: true });
    }
    const blocked = checkPartnerProvisionRateLimit({ ip: "203.0.113.1", companyCode: "NEWCODE" });
    expect(blocked.ok).toBe(false);
  });
});
