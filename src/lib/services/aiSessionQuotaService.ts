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

export async function findAiSessionPeriodUsage(
  tenantId: string,
  dateFrom: string,
  dateTo: string,
  fallbackBaseLimit: number,
): Promise<AiSessionPeriodUsage> {
  const counted = await getPeriodUsage(tenantId, dateFrom, dateTo);
  return {
    date_from: dateFrom,
    date_to: dateTo,
    sessions_used: counted?.sessions_used ?? 0,
    base_limit: counted?.base_limit ?? fallbackBaseLimit,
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
