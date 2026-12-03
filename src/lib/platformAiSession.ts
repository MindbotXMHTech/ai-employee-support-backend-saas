import {
  AI_SESSION_EVENT_OPS,
  AI_SESSION_EVENT_OUTCOMES,
  type AiSessionEventOp,
  type AiSessionEventOutcome,
  computeSessionAvailability,
  sessionsUsed,
} from "@/lib/domain/aiSessionQuota";

export interface SessionQuota {
  tenantId: string;
  baseLimit: number;
  baseUsed: number;
  topupBalance: number;
  topupUsed: number;
  updatedAt: string;
}

export interface SessionEvent {
  id: string;
  eventId: string;
  tenantId: string;
  op: AiSessionEventOp;
  outcome: AiSessionEventOutcome;
  amount: number | null;
  delta: number;
  baseLimit: number;
  baseUsed: number;
  topupBalance: number;
  topupUsed: number;
  remaining: number;
  createdAt: string;
}

export interface TenantLabel {
  id: string;
  name: string;
  slug: string;
  plan: string;
  status: string;
}

export interface SessionTenantView extends TenantLabel {
  companyCode: string | null;
  quota: SessionQuota | null;
}

export interface SessionQuotaTotals {
  provisioned: number;
  sessionsUsed: number;
  baseRemaining: number;
  topupBalance: number;
}

export interface NamedSessionEvent extends SessionEvent {
  tenantName: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function summarizeSessionQuotas(rows: SessionQuota[]): SessionQuotaTotals {
  return rows.reduce<SessionQuotaTotals>(
    (totals, row) => {
      const availability = computeSessionAvailability({
        base_limit: row.baseLimit,
        base_used: row.baseUsed,
        topup_balance: row.topupBalance,
      });
      return {
        provisioned: totals.provisioned + 1,
        sessionsUsed: totals.sessionsUsed + sessionsUsed({ base_used: row.baseUsed, topup_used: row.topupUsed }),
        baseRemaining: totals.baseRemaining + availability.baseRemaining,
        topupBalance: totals.topupBalance + row.topupBalance,
      };
    },
    { provisioned: 0, sessionsUsed: 0, baseRemaining: 0, topupBalance: 0 },
  );
}

export function sessionTenants(
  labels: TenantLabel[],
  codes: ReadonlyArray<{ tenantId: string; code: string }>,
  quotas: SessionQuota[],
): SessionTenantView[] {
  const codeByTenant = new Map(codes.map((code) => [code.tenantId, code.code]));
  const quotaByTenant = new Map(quotas.map((quota) => [quota.tenantId, quota]));
  return labels.map((label) => ({
    ...label,
    companyCode: codeByTenant.get(label.id) ?? null,
    quota: quotaByTenant.get(label.id) ?? null,
  }));
}

export function topSessionTenants(rows: SessionTenantView[], limit = 5): SessionTenantView[] {
  const provisioned: Array<SessionTenantView & { quota: SessionQuota }> = [];
  for (const row of rows) {
    if (row.quota !== null) provisioned.push({ ...row, quota: row.quota });
  }
  provisioned.sort((left, right) => {
    const used = sessionsUsed(quotaCounters(right.quota)) - sessionsUsed(quotaCounters(left.quota));
    if (used !== 0) return used;
    return left.name.localeCompare(right.name);
  });
  return provisioned.slice(0, limit);
}

export function nameSessionEvents(events: SessionEvent[], labels: TenantLabel[]): NamedSessionEvent[] {
  const nameByTenant = new Map(labels.map((label) => [label.id, label.name]));
  return events.map((event) => ({
    ...event,
    tenantName: nameByTenant.get(event.tenantId) ?? event.tenantId,
  }));
}

export function parseSessionQuotas(data: unknown): SessionQuota[] {
  if (!Array.isArray(data)) throw new Error("Invalid AI session quota list");
  return data.map(parseSessionQuota);
}

export function parseSessionEvents(data: unknown): SessionEvent[] {
  if (!Array.isArray(data)) throw new Error("Invalid AI session event list");
  return data.map(parseSessionEvent);
}

export function parseTenantLabels(data: unknown): TenantLabel[] {
  if (!Array.isArray(data)) throw new Error("Invalid tenant list");
  return data.map(parseTenantLabel);
}

export function parseCompanyCodes(data: unknown): Array<{ tenantId: string; code: string }> {
  if (!Array.isArray(data)) throw new Error("Invalid company code list");
  return data.map(parseCompanyCode);
}

function quotaCounters(quota: SessionQuota): { base_used: number; topup_used: number } {
  return { base_used: quota.baseUsed, topup_used: quota.topupUsed };
}

function parseSessionQuota(value: unknown): SessionQuota {
  const row = recordOf(value, "AI session quota");
  return {
    tenantId: parseUuid(row.tenant_id, "tenant_id"),
    baseLimit: parseCounter(row.base_limit, "base_limit"),
    baseUsed: parseCounter(row.base_used, "base_used"),
    topupBalance: parseCounter(row.topup_balance, "topup_balance"),
    topupUsed: parseCounter(row.topup_used, "topup_used"),
    updatedAt: parseTimestamp(row.updated_at, "updated_at"),
  };
}

function parseSessionEvent(value: unknown): SessionEvent {
  const row = recordOf(value, "AI session event");
  return {
    id: parseUuid(row.id, "id"),
    eventId: parseText(row.event_id, "event_id"),
    tenantId: parseUuid(row.tenant_id, "tenant_id"),
    op: parseMember(row.op, AI_SESSION_EVENT_OPS, "op"),
    outcome: parseMember(row.outcome, AI_SESSION_EVENT_OUTCOMES, "outcome"),
    amount: parseNullableCounter(row.amount, "amount"),
    delta: parseInteger(row.delta, "delta"),
    baseLimit: parseCounter(row.base_limit, "base_limit"),
    baseUsed: parseCounter(row.base_used, "base_used"),
    topupBalance: parseCounter(row.topup_balance, "topup_balance"),
    topupUsed: parseCounter(row.topup_used, "topup_used"),
    remaining: parseCounter(row.remaining, "remaining"),
    createdAt: parseTimestamp(row.created_at, "created_at"),
  };
}

function parseTenantLabel(value: unknown): TenantLabel {
  const row = recordOf(value, "tenant");
  return {
    id: parseUuid(row.id, "id"),
    name: parseText(row.name, "name"),
    slug: parseText(row.slug, "slug"),
    plan: parseText(row.plan, "plan"),
    status: parseText(row.status, "status"),
  };
}

function parseCompanyCode(value: unknown): { tenantId: string; code: string } {
  const row = recordOf(value, "company code");
  return {
    tenantId: parseUuid(row.tenant_id, "tenant_id"),
    code: parseText(row.code, "code"),
  };
}

function recordOf(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`Invalid ${label} row`);
  }
  return value as Record<string, unknown>;
}

function parseUuid(value: unknown, field: string): string {
  if (typeof value !== "string" || !UUID.test(value)) throw new Error(`Invalid ${field}`);
  return value;
}

function parseText(value: unknown, field: string): string {
  if (typeof value !== "string" || value.length === 0) throw new Error(`Invalid ${field}`);
  return value;
}

function parseTimestamp(value: unknown, field: string): string {
  if (typeof value !== "string" || Number.isNaN(Date.parse(value))) throw new Error(`Invalid ${field}`);
  return value;
}

function parseMember<T extends string>(value: unknown, members: readonly T[], field: string): T {
  for (const member of members) {
    if (value === member) return member;
  }
  throw new Error(`Invalid ${field}`);
}

function parseCounter(value: unknown, field: string): number {
  const parsed = parseInteger(value, field);
  if (parsed < 0) throw new Error(`Invalid ${field}`);
  return parsed;
}

function parseNullableCounter(value: unknown, field: string): number | null {
  if (value === null) return null;
  return parseCounter(value, field);
}

function parseInteger(value: unknown, field: string): number {
  const parsed = typeof value === "number" ? value : typeof value === "string" && /^-?\d+$/.test(value) ? Number(value) : Number.NaN;
  if (!Number.isSafeInteger(parsed)) throw new Error(`Invalid ${field}`);
  return parsed;
}
