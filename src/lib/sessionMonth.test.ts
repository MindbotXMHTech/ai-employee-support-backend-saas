import { describe, expect, it } from "vitest";
import {
  bangkokCalendarDay,
  bangkokDay,
  bangkokSessionMonth,
  formatShortTimestamp,
  sessionMonthCells,
  sessionMonthKey,
  sessionMonthStartsAt,
  shiftSessionMonth,
} from "./sessionMonth";

const decemberNoonBangkok = new Date("2026-12-02T05:00:00.000Z");

describe("session month", () => {
  it("reads the Bangkok calendar month", () => {
    expect(bangkokSessionMonth(decemberNoonBangkok)).toEqual({ year: 2026, month: 12 });
    expect(bangkokDay(decemberNoonBangkok)).toBe(2);
  });

  it("starts December at midnight Thailand time", () => {
    expect(sessionMonthKey({ year: 2026, month: 11 })).toBe("2026-11");
    expect(sessionMonthStartsAt({ year: 2026, month: 12 }).toISOString()).toBe("2026-11-30T17:00:00.000Z");
  });

  it("starts December 2026 on Tuesday", () => {
    const cells = sessionMonthCells({ year: 2026, month: 12 });
    expect(cells.slice(0, 7)).toEqual([null, null, 1, 2, 3, 4, 5]);
    expect(cells.filter((day) => day !== null)).toHaveLength(31);
    expect(shiftSessionMonth({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
  });

  it("formats a timestamp as a short Thailand time", () => {
    expect(formatShortTimestamp("2026-12-02T09:04:00.000Z")).toBe("2 Dec, 16:04");
    expect(bangkokCalendarDay("2026-12-02T09:04:00.000Z")).toBe("2026-12-02");
  });
});
