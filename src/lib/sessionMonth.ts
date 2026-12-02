const BANGKOK = "Asia/Bangkok";
const BANGKOK_AHEAD_OF_UTC_MS = 7 * 60 * 60 * 1000;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export type SessionMonth = {
  year: number;
  month: number;
};

export function bangkokSessionMonth(now: Date): SessionMonth {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: BANGKOK,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  return {
    year: numberPart(parts, "year"),
    month: numberPart(parts, "month"),
  };
}

export function bangkokDay(now: Date): number {
  return Number(new Intl.DateTimeFormat("en-US", { timeZone: BANGKOK, day: "numeric" }).format(now));
}

export function sessionMonthKey(month: SessionMonth): string {
  return `${month.year}-${String(month.month).padStart(2, "0")}`;
}

export function shiftSessionMonth(month: SessionMonth, delta: number): SessionMonth {
  const index = month.year * 12 + (month.month - 1) + delta;
  const year = Math.floor(index / 12);
  return { year, month: index - year * 12 + 1 };
}

export function sessionMonthStartsAt(month: SessionMonth): Date {
  return new Date(Date.UTC(month.year, month.month - 1, 1) - BANGKOK_AHEAD_OF_UTC_MS);
}

export function sessionMonthTitle(month: SessionMonth): string {
  return new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(month.year, month.month - 1, 1, 12)));
}

export function sessionMonthCells(month: SessionMonth): Array<number | null> {
  const weekday = new Intl.DateTimeFormat("en-US", {
    timeZone: BANGKOK,
    weekday: "short",
  }).format(sessionMonthStartsAt(month));
  const leading = WEEKDAYS.indexOf(weekday as (typeof WEEKDAYS)[number]);
  if (leading < 0) throw new Error("Unknown weekday");
  const days = new Date(Date.UTC(month.year, month.month, 0)).getUTCDate();
  const cells: Array<number | null> = Array.from({ length: leading }, () => null);
  for (let day = 1; day <= days; day += 1) cells.push(day);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export function bangkokCalendarDay(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: BANGKOK,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const year = numberPart(parts, "year");
  const month = numberPart(parts, "month");
  const day = numberPart(parts, "day");
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function formatCalendarDay(day: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${day}T12:00:00Z`));
}

export function formatShortTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: BANGKOK,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

function numberPart(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): number {
  const value = parts.find((part) => part.type === type)?.value;
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) throw new Error(`Missing ${type}`);
  return parsed;
}
