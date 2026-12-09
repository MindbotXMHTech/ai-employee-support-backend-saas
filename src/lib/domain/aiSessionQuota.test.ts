import { describe, expect, it } from "vitest";
import { AI_SESSION_NOT_PROVISIONED_MESSAGE, checkAiSessionQuota, computeSessionAvailability, parseUsageQuery, sessionsUsed, toAiSessionSnapshot, toAiSessionUsageBody, toAiSessionUsageResponse } from "./aiSessionQuota";

describe("sessionsUsed", () => {
  it("adds base spends and topup spends", () => {
    expect(sessionsUsed({ base_used: 4, topup_used: 2 })).toBe(6);
  });

  it("stays zero when nothing has been spent", () => {
    expect(sessionsUsed({ base_used: 0, topup_used: 0 })).toBe(0);
  });
});

describe("computeSessionAvailability", () => {
  it("returns zeros when every counter is zero", () => {
    expect(
      computeSessionAvailability({ base_limit: 0, base_used: 0, topup_balance: 0 }),
    ).toEqual({
      baseRemaining: 0,
      topupRemaining: 0,
      remaining: 0,
    });
  });

  it("counts unused base when there is no topup", () => {
    expect(
      computeSessionAvailability({ base_limit: 10, base_used: 3, topup_balance: 0 }),
    ).toEqual({
      baseRemaining: 7,
      topupRemaining: 0,
      remaining: 7,
    });
  });

  it("counts topup when base is used up", () => {
    expect(
      computeSessionAvailability({ base_limit: 5, base_used: 5, topup_balance: 2 }),
    ).toEqual({
      baseRemaining: 0,
      topupRemaining: 2,
      remaining: 2,
    });
  });

  it("adds remaining base and topup", () => {
    expect(
      computeSessionAvailability({ base_limit: 10, base_used: 4, topup_balance: 3 }),
    ).toEqual({
      baseRemaining: 6,
      topupRemaining: 3,
      remaining: 9,
    });
  });

  it("keeps topup when base_used is above base_limit", () => {
    expect(
      computeSessionAvailability({ base_limit: 4, base_used: 9, topup_balance: 3 }),
    ).toEqual({
      baseRemaining: 0,
      topupRemaining: 3,
      remaining: 3,
    });
  });
});

describe("parseUsageQuery", () => {
  function params(query: string) {
    return new URLSearchParams(query);
  }

  it("treats omitted dates as the live balance", () => {
    expect(parseUsageQuery(params(""))).toEqual({ kind: "live" });
  });

  it("rejects a blank date that was sent", () => {
    const message = "date_from and date_to must both be set or both be omitted";
    for (const query of ["date_from=", "date_to=", "date_from=&date_to=", "date_from=%20&date_to=%20"]) {
      const result = parseUsageQuery(params(query));
      expect(result).toEqual({ kind: "invalid", message });
    }
  });

  it("accepts an inclusive calendar range", () => {
    expect(parseUsageQuery(params("date_from=2026-03-01&date_to=2026-03-31"))).toEqual({
      kind: "period",
      dateFrom: "2026-03-01",
      dateTo: "2026-03-31",
    });
  });

  it("rejects one date, a bad day, and a reversed range", () => {
    const message = (query: string) => {
      const result = parseUsageQuery(params(query));
      if (result.kind !== "invalid") throw new Error(`expected invalid for ${query}`);
      return result.message;
    };
    expect(message("date_from=2026-03-01")).toBe(
      "date_from and date_to must both be set or both be omitted",
    );
    expect(message("date_from=2026-02-31&date_to=2026-03-01")).toBe(
      "Invalid date_from or date_to; use YYYY-MM-DD",
    );
    expect(message("date_from=2026-04-01&date_to=2026-03-01")).toBe(
      "date_from must not be after date_to",
    );
  });
});

describe("checkAiSessionQuota", () => {
  it("treats a missing row as not enrolled", () => {
    expect(checkAiSessionQuota(null)).toEqual({ enrolled: false });
  });

  it("allows a chat when base or topup remains", () => {
    expect(checkAiSessionQuota({ base_limit: 1, base_used: 1, topup_balance: 2 })).toEqual({
      enrolled: true,
      allowed: true,
      sessions: { base_remaining: 0, topup_balance: 2, remaining: 2 },
    });
  });

  it("blocks when the row has nothing left", () => {
    expect(checkAiSessionQuota({ base_limit: 1, base_used: 1, topup_balance: 0 })).toEqual({
      enrolled: true,
      allowed: false,
      sessions: { base_remaining: 0, topup_balance: 0, remaining: 0 },
    });
  });

  it("maps a missing row to the usage body", () => {
    expect(toAiSessionUsageBody(null)).toEqual({
      ai_session: null,
      message: AI_SESSION_NOT_PROVISIONED_MESSAGE,
    });
  });

  it("keeps the chat snapshot shape", () => {
    expect(toAiSessionSnapshot({ base_limit: 10, base_used: 4, topup_balance: 3 })).toEqual({
      base_remaining: 6,
      topup_balance: 3,
      remaining: 9,
    });
  });
});

describe("toAiSessionUsageResponse", () => {
  const march = { date_from: "2026-03-01", date_to: "2026-03-31", sessions_used: 110, base_limit: 150 };

  it("reports base and topup limit, used, and remaining without a period", () => {
    const body = toAiSessionUsageBody({ base_limit: 10, base_used: 4, topup_used: 1, topup_balance: 3 });
    expect(body).toEqual({
      ai_session: {
        base: { limit: 10, used: 4, remaining: 6 },
        topup: { used: 1, remaining: 3 },
        remaining: 9,
      },
    });
    expect(body).not.toHaveProperty("period");
  });

  it("attaches the period unchanged next to the live balance", () => {
    expect(
      toAiSessionUsageResponse({ base_limit: 150, base_used: 40, topup_used: 0, topup_balance: 0 }, march),
    ).toEqual({
      ai_session: {
        base: { limit: 150, used: 40, remaining: 110 },
        topup: { used: 0, remaining: 0 },
        remaining: 110,
      },
      period: march,
    });
  });

  it("floors base remaining at zero and leaves only the topup remainder", () => {
    expect(
      toAiSessionUsageBody({ base_limit: 4, base_used: 9, topup_used: 2, topup_balance: 3 }),
    ).toEqual({
      ai_session: {
        base: { limit: 4, used: 9, remaining: 0 },
        topup: { used: 2, remaining: 3 },
        remaining: 3,
      },
    });
  });

  it("says not provisioned for a missing row even when a period was asked", () => {
    expect(toAiSessionUsageResponse(null, march)).toEqual({
      ai_session: null,
      message: AI_SESSION_NOT_PROVISIONED_MESSAGE,
    });
  });
});
