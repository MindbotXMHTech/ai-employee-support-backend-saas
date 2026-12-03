import { afterEach, describe, expect, it, vi } from "vitest";

const TENANT = "11111111-1111-4111-8111-111111111111";

const labelRow = {
  id: TENANT,
  name: "Acme",
  slug: "acme",
  plan: "pro",
  status: "active",
};

const quotaRow = {
  tenant_id: TENANT,
  base_limit: 100,
  base_used: 4,
  topup_balance: 3,
  topup_used: 1,
  updated_at: "2026-12-02T07:00:00.000Z",
};

describe("loadSessionOverview", () => {
  afterEach(() => {
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it("reads the live quota table for the current Bangkok month", async () => {
    const rpcNames: string[] = [];
    vi.doMock("@/lib/supabase/server", () => ({
      hasSupabaseConfig: () => true,
      createSupabaseServiceClient: () => ({
        rpc: async (name: string) => {
          rpcNames.push(name);
          return { data: [quotaRow], error: null };
        },
        from: (table: string) => tenantQuery(table),
      }),
    }));

    const { loadSessionOverview } = await import("./platformAiSessionService");
    const overview = await loadSessionOverview();

    expect(rpcNames).toEqual(["list_ai_session_quotas"]);
    expect(overview.totals).toEqual({
      provisioned: 1,
      sessionsUsed: 5,
      baseRemaining: 96,
      topupBalance: 3,
    });
    expect(overview.totalTenants).toBe(2);
    expect(overview.activeTenants).toBe(1);
    expect(overview.topTenants.map((row) => row.name)).toEqual(["Acme"]);
  });
});

describe("loadSessionUsage", () => {
  afterEach(() => {
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it("reads live quotas and does not query company codes", async () => {
    const rpcNames: string[] = [];
    const tables: string[] = [];
    vi.doMock("@/lib/supabase/server", () => ({
      hasSupabaseConfig: () => true,
      createSupabaseServiceClient: () => ({
        rpc: async (name: string) => {
          rpcNames.push(name);
          return { data: [quotaRow], error: null };
        },
        from: (table: string) => {
          tables.push(table);
          return tenantQuery(table);
        },
      }),
    }));

    const { loadSessionUsage } = await import("./platformAiSessionService");
    const usage = await loadSessionUsage();

    expect(rpcNames).toEqual(["list_ai_session_quotas"]);
    expect(tables).toEqual(["tenants"]);
    expect(usage.totals.sessionsUsed).toBe(5);
    expect(usage.rows.map((row) => row.name)).toEqual(["Acme"]);
    expect(usage.rows[0]?.companyCode).toBeNull();
  });
});

function tenantQuery(table: string) {
  if (table !== "tenants") throw new Error(`Unexpected table ${table}`);
  let countedActive = false;
  const chain = {
    select: () => chain,
    eq: () => {
      countedActive = true;
      return chain;
    },
    order: () => chain,
    then: (
      resolve: (value: { data: unknown; error: null; count: number }) => unknown,
      reject: (reason: unknown) => unknown,
    ) =>
      Promise.resolve({
        data: countedActive ? null : [labelRow],
        error: null,
        count: countedActive ? 1 : 2,
      }).then(resolve, reject),
  };
  return chain;
}
