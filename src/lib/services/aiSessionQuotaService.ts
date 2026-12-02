import {
  checkAiSessionQuota,
  toAiSessionSnapshot,
  type AiSessionPeriodUsage,
  type AiSessionSnapshot,
} from "@/lib/domain/aiSessionQuota";
import {
  consumeSession,
  consumeSessionEvent,
  getPeriodUsage,
  getQuota,
} from "@/lib/repositories/aiSessionQuotaRepository";

export { checkAiSessionQuota, toAiSessionSnapshot, type AiSessionSnapshot };

/** Reads the tenant row. Null means the tenant is not on AI sessions. This does not insert or spend. */
export async function findAiSessionQuota(tenantId: string) {
  return getQuota(tenantId);
}

/** Counts applied consumes in the Bangkok date range. Null means the tenant has no quota row. */
export async function findAiSessionPeriodUsage(
  tenantId: string,
  dateFrom: string,
  dateTo: string,
): Promise<AiSessionPeriodUsage | null> {
  const row = await getPeriodUsage(tenantId, dateFrom, dateTo);
  if (!row) return null;
  return {
    date_from: dateFrom,
    date_to: dateTo,
    sessions_used: row.sessions_used,
    base_limit: row.base_limit,
  };
}

/** Spends one session. The RPC returns exhausted without writing when the row is missing or empty. */
export async function consumeAiSession(tenantId: string) {
  return consumeSession(tenantId);
}

/** Claims eventId and spends at most once. A replay returns the current balance. */
export async function consumeAiSessionEvent(companyCode: string, eventId: string) {
  return consumeSessionEvent({ companyCode, eventId });
}
