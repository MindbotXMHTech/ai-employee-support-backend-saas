import { afterEach, describe, expect, it, vi } from "vitest";

const getPeriodUsage = vi.hoisted(() => vi.fn());

vi.mock("@/lib/repositories/aiSessionQuotaRepository", () => ({
  getPeriodUsage,
  getQuota: vi.fn(),
  consumeSession: vi.fn(),
  consumeSessionEvent: vi.fn(),
}));

const { findAiSessionPeriodUsage } = await import("./aiSessionQuotaService");

describe("findAiSessionPeriodUsage", () => {
  afterEach(() => {
    getPeriodUsage.mockReset();
  });

  it("returns the counted sessions and the base from that read", async () => {
    getPeriodUsage.mockResolvedValue({ sessions_used: 110, base_limit: 80 });

    await expect(
      findAiSessionPeriodUsage("tenant-1", "2026-03-01", "2026-03-31", 150),
    ).resolves.toEqual({
      date_from: "2026-03-01",
      date_to: "2026-03-31",
      sessions_used: 110,
      base_limit: 80,
    });
    expect(getPeriodUsage).toHaveBeenCalledWith("tenant-1", "2026-03-01", "2026-03-31");
  });

  it("returns zero sessions and the quota base when the range query is empty", async () => {
    getPeriodUsage.mockResolvedValue(null);

    await expect(
      findAiSessionPeriodUsage("tenant-1", "2026-03-01", "2026-03-31", 150),
    ).resolves.toEqual({
      date_from: "2026-03-01",
      date_to: "2026-03-31",
      sessions_used: 0,
      base_limit: 150,
    });
  });
});
