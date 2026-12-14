/** Stored on ai_session_events.op. Chat spends are consume. */
export const AI_SESSION_EVENT_OPS = ["set_base", "add_topup", "reset_base", "consume"] as const;

export type AiSessionEventOp = (typeof AI_SESSION_EVENT_OPS)[number];

/** Stored on ai_session_events.outcome. company_code_not_found is not a row. */
export const AI_SESSION_EVENT_OUTCOMES = [
  "applied",
  "replayed",
  "exhausted",
  "not_provisioned",
  "event_id_conflict",
] as const;

export type AiSessionEventOutcome = (typeof AI_SESSION_EVENT_OUTCOMES)[number];

export const AI_SESSION_CONSUME_OUTCOMES = [
  "consumed_base",
  "consumed_topup",
  "exhausted",
] as const;

export type AiSessionConsumeOutcome = (typeof AI_SESSION_CONSUME_OUTCOMES)[number];

/** One chat spend claimed by event_id. A replay does not spend again. */
export const AI_SESSION_CONSUME_EVENT_OUTCOMES = [
  "applied",
  "replayed",
  "exhausted",
  "not_provisioned",
  "company_code_not_found",
  "event_id_conflict",
] as const;

export type AiSessionConsumeEventOutcome = (typeof AI_SESSION_CONSUME_EVENT_OUTCOMES)[number];

export interface AiSessionConsumeEventResult extends AiSessionQuotaCounters {
  outcome: AiSessionConsumeEventOutcome;
}

export interface AiSessionQuotaCounters {
  base_limit: number;
  base_used: number;
  topup_balance: number;
}

export interface AiSessionUsageCounters extends AiSessionQuotaCounters {
  topup_used: number;
}

export interface AiSessionQuota extends AiSessionUsageCounters {
  updated_at: string;
}

export interface AiSessionConsumeResult extends AiSessionQuotaCounters {
  outcome: AiSessionConsumeOutcome;
}

export interface SessionAvailability {
  baseRemaining: number;
  topupRemaining: number;
  remaining: number;
}

/** Sessions already spent. base_used counts base spends. topup_used counts topup spends. */
export function sessionsUsed(counters: { base_used: number; topup_used: number }): number {
  return counters.base_used + counters.topup_used;
}

/** setBase may lower base_limit below base_used. That stored row is valid. */
export function computeSessionAvailability(counters: AiSessionQuotaCounters): SessionAvailability {
  const baseRemaining = Math.max(counters.base_limit - counters.base_used, 0);
  const topupRemaining = counters.topup_balance;
  return {
    baseRemaining,
    topupRemaining,
    remaining: baseRemaining + topupRemaining,
  };
}

/** Returned by GET /api/v2/usage and POST /api/v2/chat when the tenant has no AI-session row. */
export const AI_SESSION_NOT_PROVISIONED_MESSAGE = "Session has not been provisioned yet";

/** JSON shape returned to chat callers. A missing row is not this object. */
export interface AiSessionSnapshot {
  base_remaining: number;
  topup_balance: number;
  remaining: number;
}

/** JSON shape returned by GET /api/v2/usage. Topup has no limit. */
export interface AiSessionUsageBalance {
  base: { limit: number; used: number; remaining: number };
  topup: { used: number; remaining: number };
  remaining: number;
}

export interface AiSessionPeriodUsage {
  date_from: string;
  date_to: string;
  sessions_used: number;
  base_limit: number;
}

export type AiSessionUsageBody =
  | { ai_session: null; message: string }
  | { ai_session: AiSessionUsageBalance }
  | { ai_session: AiSessionUsageBalance; period: AiSessionPeriodUsage };

export type UsageQuery =
  | { kind: "live" }
  | { kind: "period"; dateFrom: string; dateTo: string }
  | { kind: "invalid"; message: string };

const USAGE_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

function isUsageDay(value: string): boolean {
  const match = USAGE_DAY.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() + 1 === month &&
    parsed.getUTCDate() === day
  );
}

const BOTH_DATES_MESSAGE = "date_from and date_to must both be set or both be omitted";

/** Both parameters absent is the live balance. A blank value is not absent. */
export function parseUsageQuery(params: { get(name: string): string | null }): UsageQuery {
  const rawFrom = params.get("date_from");
  const rawTo = params.get("date_to");
  if (rawFrom === null && rawTo === null) return { kind: "live" };

  const dateFrom = rawFrom?.trim() ?? "";
  const dateTo = rawTo?.trim() ?? "";
  if (dateFrom === "" || dateTo === "") {
    return { kind: "invalid", message: BOTH_DATES_MESSAGE };
  }
  if (!isUsageDay(dateFrom) || !isUsageDay(dateTo)) {
    return { kind: "invalid", message: "Invalid date_from or date_to; use YYYY-MM-DD" };
  }
  if (dateFrom > dateTo) {
    return { kind: "invalid", message: "date_from must not be after date_to" };
  }
  return { kind: "period", dateFrom, dateTo };
}

/** Same body as GET /api/v2/usage. A missing row is null. A period is attached only when asked and the row exists. */
export function toAiSessionUsageResponse(
  row: AiSessionUsageCounters | null,
  period: AiSessionPeriodUsage | null,
): AiSessionUsageBody {
  if (row === null) {
    return { ai_session: null, message: AI_SESSION_NOT_PROVISIONED_MESSAGE };
  }
  const availability = computeSessionAvailability(row);
  const aiSession: AiSessionUsageBalance = {
    base: { limit: row.base_limit, used: row.base_used, remaining: availability.baseRemaining },
    topup: { used: row.topup_used, remaining: availability.topupRemaining },
    remaining: availability.remaining,
  };
  if (period === null) return { ai_session: aiSession };
  return { ai_session: aiSession, period };
}

/** Live balance. Counters are not spent here. */
export function toAiSessionUsageBody(row: AiSessionUsageCounters | null): AiSessionUsageBody {
  return toAiSessionUsageResponse(row, null);
}

export function toAiSessionSnapshot(counters: AiSessionQuotaCounters): AiSessionSnapshot {
  const availability = computeSessionAvailability(counters);
  return {
    base_remaining: availability.baseRemaining,
    topup_balance: counters.topup_balance,
    remaining: availability.remaining,
  };
}

/** Read-only gate. Null means this tenant has no AI-session row. A row never spends a unit here. */
export function checkAiSessionQuota(
  row: AiSessionQuotaCounters | null,
): { enrolled: false } | { enrolled: true; allowed: boolean; sessions: AiSessionSnapshot } {
  if (row === null) return { enrolled: false };
  const sessions = toAiSessionSnapshot(row);
  return { enrolled: true, allowed: sessions.remaining > 0, sessions };
}
