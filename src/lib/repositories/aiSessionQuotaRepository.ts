import { createSupabaseServiceClient } from "@/lib/supabase/server";
import {
  AI_SESSION_CONSUME_EVENT_OUTCOMES,
  AI_SESSION_CONSUME_OUTCOMES,
  type AiSessionConsumeEventOutcome,
  type AiSessionConsumeEventResult,
  type AiSessionConsumeOutcome,
  type AiSessionConsumeResult,
  type AiSessionQuota,
  type AiSessionQuotaCounters,
} from "@/lib/domain/aiSessionQuota";
import {
  PARTNER_AI_SESSION_OP_OUTCOMES,
  type PartnerAiSessionOp,
  type PartnerAiSessionOpOutcome,
  type PartnerAiSessionOpResult,
} from "@/lib/domain/partnerAiSession";

const POSTGRES_INT_MAX = 2_147_483_647;

type AiSessionWrittenQuota = Omit<AiSessionQuota, "topup_used">;

const RPC = {
  getQuota: "get_ai_session_quota",
  upsertQuota: "upsert_ai_session_quota",
  consumeSession: "consume_ai_session",
  consumeSessionEvent: "consume_ai_session_event",
  setBase: "set_ai_session_base",
  addTopup: "add_ai_session_topup",
  resetBase: "reset_ai_session_base",
  applyPartnerOp: "apply_partner_ai_session_op",
  getPeriodUsage: "get_ai_session_period_usage",
} as const;

export async function getPeriodUsage(
  tenantId: string,
  dateFrom: string,
  dateTo: string,
): Promise<{ sessions_used: number; base_limit: number } | null> {
  const rows = rowsOf(
    await callRpc(RPC.getPeriodUsage, {
      p_tenant_id: tenantId,
      p_date_from: dateFrom,
      p_date_to: dateTo,
    }),
  );
  if (rows.length === 0) return null;
  const row = recordOf(onlyRow(rows));
  return {
    sessions_used: parseBigCount(row.sessions_used, "sessions_used"),
    base_limit: parseCounter(row.base_limit, "base_limit"),
  };
}

export async function getQuota(tenantId: string): Promise<AiSessionQuota | null> {
  const rows = rowsOf(await callRpc(RPC.getQuota, { tenant_id: tenantId }));
  if (rows.length === 0) return null;
  return parseQuotaRow(onlyRow(rows));
}

export async function upsertQuota(tenantId: string): Promise<AiSessionWrittenQuota> {
  return parseWrittenRow(onlyRow(rowsOf(await callRpc(RPC.upsertQuota, { tenant_id: tenantId }))));
}

export async function consumeSessionEvent(input: {
  companyCode: string;
  eventId: string;
}): Promise<AiSessionConsumeEventResult> {
  const row = recordOf(
    onlyRow(
      rowsOf(
        await callRpc(RPC.consumeSessionEvent, {
          p_company_code: input.companyCode,
          p_event_id: input.eventId,
        }),
      ),
    ),
  );
  return { outcome: parseConsumeEventOutcome(row.outcome), ...parseCounters(row) };
}

export async function consumeSession(tenantId: string): Promise<AiSessionConsumeResult> {
  const rows = rowsOf(await callRpc(RPC.consumeSession, { tenant_id: tenantId }));
  // An empty payload means the tenant has no row. This branch returns exhausted and writes nothing.
  if (rows.length === 0) {
    return { outcome: "exhausted", base_limit: 0, base_used: 0, topup_balance: 0 };
  }
  return parseConsumeRow(onlyRow(rows));
}

export async function setBase(tenantId: string, baseLimit: number): Promise<AiSessionWrittenQuota> {
  return parseWrittenRow(
    onlyRow(
      rowsOf(await callRpc(RPC.setBase, { tenant_id: tenantId, new_base_limit: baseLimit })),
    ),
  );
}

export async function addTopup(tenantId: string, amount: number): Promise<AiSessionWrittenQuota> {
  return parseWrittenRow(
    onlyRow(rowsOf(await callRpc(RPC.addTopup, { tenant_id: tenantId, amount }))),
  );
}

export async function resetBase(tenantId: string, baseLimit?: number): Promise<AiSessionWrittenQuota> {
  return parseWrittenRow(
    onlyRow(
      rowsOf(
        await callRpc(RPC.resetBase, {
          tenant_id: tenantId,
          new_base_limit: baseLimit ?? null,
        }),
      ),
    ),
  );
}

export async function applyPartnerOp(input: {
  companyCode: string;
  op: PartnerAiSessionOp;
  amount: number | null;
  eventId: string;
  occurredAt: string | null;
  updatedBy: string | null;
}): Promise<PartnerAiSessionOpResult> {
  const row = recordOf(
    onlyRow(
      rowsOf(
        await callRpc(RPC.applyPartnerOp, {
          p_company_code: input.companyCode,
          p_op: input.op,
          p_amount: input.amount,
          p_event_id: input.eventId,
          p_occurred_at: input.occurredAt,
          p_updated_by: input.updatedBy,
        }),
      ),
    ),
  );
  return { outcome: parsePartnerOpOutcome(row.outcome), ...parseCounters(row) };
}

async function callRpc(fn: string, args: Record<string, unknown>): Promise<unknown> {
  const supabase = createSupabaseServiceClient();
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw error;
  return data;
}

function rowsOf(data: unknown): unknown[] {
  if (data == null) return [];
  if (Array.isArray(data)) return data;
  throw new Error("Unexpected AI session quota RPC payload");
}

function onlyRow(rows: unknown[]): unknown {
  if (rows.length === 0) {
    throw new Error("AI session quota row is missing");
  }
  if (rows.length !== 1) {
    throw new Error("Expected one AI session quota row");
  }
  return rows[0];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function recordOf(value: unknown): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new Error("Invalid AI session quota row");
  }
  return value;
}

function parseBigCount(value: unknown, field: string): number {
  const numeric = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  if (
    typeof numeric !== "number" ||
    !Number.isInteger(numeric) ||
    numeric < 0 ||
    numeric > Number.MAX_SAFE_INTEGER
  ) {
    throw new Error(`Invalid ${field}`);
  }
  return numeric;
}

function parseCounter(value: unknown, field: string): number {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < 0 ||
    value > POSTGRES_INT_MAX
  ) {
    throw new Error(`Invalid ${field}`);
  }
  return value;
}

function parseCounters(row: Record<string, unknown>): AiSessionQuotaCounters {
  return {
    base_limit: parseCounter(row.base_limit, "base_limit"),
    base_used: parseCounter(row.base_used, "base_used"),
    topup_balance: parseCounter(row.topup_balance, "topup_balance"),
  };
}

function parseConsumeEventOutcome(value: unknown): AiSessionConsumeEventOutcome {
  for (const outcome of AI_SESSION_CONSUME_EVENT_OUTCOMES) {
    if (value === outcome) return outcome;
  }
  throw new Error("Invalid AI session consume event outcome");
}

function parseOutcome(value: unknown): AiSessionConsumeOutcome {
  for (const outcome of AI_SESSION_CONSUME_OUTCOMES) {
    if (value === outcome) return outcome;
  }
  throw new Error("Invalid AI session consume outcome");
}

function parsePartnerOpOutcome(value: unknown): PartnerAiSessionOpOutcome {
  for (const outcome of PARTNER_AI_SESSION_OP_OUTCOMES) {
    if (value === outcome) return outcome;
  }
  throw new Error("Invalid partner AI session op outcome");
}

function parseQuotaRow(value: unknown): AiSessionQuota {
  const row = recordOf(value);
  return { ...parseWrittenRow(row), topup_used: parseCounter(row.topup_used, "topup_used") };
}

function parseWrittenRow(value: unknown): AiSessionWrittenQuota {
  const row = recordOf(value);
  if (typeof row.updated_at !== "string" || row.updated_at.length === 0) {
    throw new Error("Invalid updated_at");
  }
  return { ...parseCounters(row), updated_at: row.updated_at };
}

function parseConsumeRow(value: unknown): AiSessionConsumeResult {
  const row = recordOf(value);
  return { outcome: parseOutcome(row.outcome), ...parseCounters(row) };
}
