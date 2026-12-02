import {
  nameSessionEvents,
  parseCompanyCodes,
  parseSessionEvents,
  parseSessionQuotas,
  parseTenantLabels,
  sessionTenants,
  summarizeSessionQuotas,
  topSessionTenants,
  type NamedSessionEvent,
  type SessionQuota,
  type SessionQuotaTotals,
  type SessionTenantView,
} from "@/lib/platformAiSession";
import {
  bangkokSessionMonth,
  compareSessionMonths,
  sessionMonthEndsAt,
  type SessionMonth,
} from "@/lib/sessionMonth";
import { createSupabaseServiceClient, hasSupabaseConfig } from "@/lib/supabase/server";

const EVENT_PAGE_SIZE = 50;

export async function loadSessionOverview(month: SessionMonth): Promise<{
  totalTenants: number;
  activeTenants: number;
  totals: SessionQuotaTotals;
  topTenants: SessionTenantView[];
}> {
  const [labels, quotas, counts] = await Promise.all([
    loadTenantLabels(),
    loadQuotasForMonth(month),
    loadTenantCounts(),
  ]);
  return {
    totalTenants: counts.totalTenants,
    activeTenants: counts.activeTenants,
    totals: summarizeSessionQuotas(quotas),
    topTenants: topSessionTenants(sessionTenants(labels, [], quotas)),
  };
}

export async function loadSessionTenantRows(month: SessionMonth): Promise<SessionTenantView[]> {
  const [labels, codes, quotas] = await Promise.all([
    loadTenantLabels(),
    loadCompanyCodes(),
    loadQuotasForMonth(month),
  ]);
  return sessionTenants(labels, codes, quotas);
}

export async function loadSessionUsage(month: SessionMonth): Promise<{ totals: SessionQuotaTotals; rows: SessionTenantView[] }> {
  const rows = (await loadSessionTenantRows(month)).filter((row): row is SessionTenantView & { quota: SessionQuota } => row.quota !== null);
  return {
    totals: summarizeSessionQuotas(rows.map((row) => row.quota)),
    rows,
  };
}

export async function loadSessionEvents(): Promise<NamedSessionEvent[]> {
  if (!hasSupabaseConfig()) return [];
  const supabase = createSupabaseServiceClient();
  const [{ data, error }, labels] = await Promise.all([
    supabase.rpc("list_ai_session_events", { p_limit: EVENT_PAGE_SIZE }),
    loadTenantLabels(),
  ]);
  if (error) throw new Error(error.message);
  return nameSessionEvents(parseSessionEvents(data), labels);
}

async function loadQuotasForMonth(month: SessionMonth): Promise<SessionQuota[]> {
  const now = new Date();
  if (compareSessionMonths(month, bangkokSessionMonth(now)) === 0) return loadSessionQuotas();
  return loadBalancesAsOf(sessionMonthEndsAt(month));
}

async function loadBalancesAsOf(before: Date): Promise<SessionQuota[]> {
  if (!hasSupabaseConfig()) return [];
  const supabase = createSupabaseServiceClient();
  const { data, error } = await supabase.rpc("list_ai_session_balances_as_of", {
    p_before: before.toISOString(),
  });
  if (error) throw new Error(error.message);
  return parseSessionQuotas(data);
}

async function loadSessionQuotas(): Promise<SessionQuota[]> {
  if (!hasSupabaseConfig()) return [];
  const supabase = createSupabaseServiceClient();
  const { data, error } = await supabase.rpc("list_ai_session_quotas");
  if (error) throw new Error(error.message);
  return parseSessionQuotas(data);
}

async function loadTenantLabels() {
  if (!hasSupabaseConfig()) return [];
  const supabase = createSupabaseServiceClient();
  const { data, error } = await supabase
    .from("tenants")
    .select("id, name, slug, plan, status")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return parseTenantLabels(data);
}

async function loadCompanyCodes() {
  if (!hasSupabaseConfig()) return [];
  const supabase = createSupabaseServiceClient();
  const { data, error } = await supabase
    .from("tenant_company_codes")
    .select("tenant_id, code")
    .eq("status", "active");
  if (error) throw new Error(error.message);
  return parseCompanyCodes(data);
}

async function loadTenantCounts(): Promise<{ totalTenants: number; activeTenants: number }> {
  if (!hasSupabaseConfig()) return { totalTenants: 0, activeTenants: 0 };
  const supabase = createSupabaseServiceClient();
  const [{ count: totalTenants, error: totalError }, { count: activeTenants, error: activeError }] = await Promise.all([
    supabase.from("tenants").select("id", { count: "exact", head: true }),
    supabase.from("tenants").select("id", { count: "exact", head: true }).eq("status", "active"),
  ]);
  if (totalError) throw new Error(totalError.message);
  if (activeError) throw new Error(activeError.message);
  return { totalTenants: totalTenants ?? 0, activeTenants: activeTenants ?? 0 };
}
