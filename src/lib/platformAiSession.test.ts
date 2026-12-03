import { describe, expect, it } from "vitest";
import {
  nameSessionEvents,
  parseSessionEvents,
  parseSessionQuotas,
  sessionTenants,
  summarizeSessionQuotas,
  topSessionTenants,
  type SessionQuota,
  type TenantLabel,
} from "./platformAiSession";

const TENANT_A = "11111111-1111-4111-8111-111111111111";
const TENANT_B = "22222222-2222-4222-8222-222222222222";
const TENANT_C = "33333333-3333-4333-8333-333333333333";
const EVENT_ID = "44444444-4444-4444-8444-444444444444";

function label(id: string, name: string): TenantLabel {
  return { id, name, slug: name.toLowerCase(), plan: "pro", status: "active" };
}

function quota(tenantId: string, baseUsed: number, topupUsed: number, topupBalance = 0): SessionQuota {
  return {
    tenantId,
    baseLimit: 100,
    baseUsed,
    topupBalance,
    topupUsed,
    updatedAt: "2026-12-02T07:00:00.000Z",
  };
}

describe("summarizeSessionQuotas", () => {
  it("counts provisioned rows and adds spent sessions", () => {
    expect(summarizeSessionQuotas([quota(TENANT_A, 4, 1, 3), quota(TENANT_B, 2, 0, 5)])).toEqual({
      provisioned: 2,
      sessionsUsed: 7,
      baseRemaining: 194,
      topupBalance: 8,
    });
  });
});

describe("sessionTenants", () => {
  it("keeps a tenant with no quota row and attaches the active company code", () => {
    const rows = sessionTenants(
      [label(TENANT_A, "Acme")],
      [{ tenantId: TENANT_A, code: "ACME" }],
      [],
    );
    expect(rows).toEqual([
      {
        ...label(TENANT_A, "Acme"),
        companyCode: "ACME",
        quota: null,
      },
    ]);
  });
});

describe("topSessionTenants", () => {
  it("ranks provisioned tenants by sessions used and skips tenants with no quota", () => {
    const rows = sessionTenants(
      [label(TENANT_A, "Acme"), label(TENANT_B, "Bright"), label(TENANT_C, "Cedar")],
      [],
      [quota(TENANT_A, 1, 0), quota(TENANT_C, 3, 2)],
    );
    expect(topSessionTenants(rows).map((row) => row.name)).toEqual(["Cedar", "Acme"]);
  });

  it("breaks a tie by tenant name", () => {
    const rows = sessionTenants(
      [label(TENANT_B, "Bright"), label(TENANT_A, "Acme")],
      [],
      [quota(TENANT_A, 2, 0), quota(TENANT_B, 2, 0)],
    );
    expect(topSessionTenants(rows).map((row) => row.name)).toEqual(["Acme", "Bright"]);
  });
});

describe("parseSessionQuotas", () => {
  it("reads the quota columns returned by list_ai_session_quotas", () => {
    expect(
      parseSessionQuotas([
        {
          tenant_id: TENANT_A,
          base_limit: 100,
          base_used: 4,
          topup_balance: 3,
          topup_used: "2",
          updated_at: "2026-12-02T07:00:00.000Z",
        },
      ]),
    ).toEqual([quota(TENANT_A, 4, 2, 3)]);
  });

  it("rejects a row that is not a quota object", () => {
    expect(() => parseSessionQuotas([{ tenant_id: TENANT_A }])).toThrow("Invalid base_limit");
  });
});

describe("parseSessionEvents", () => {
  it("reads an ai_session_events row, including a negative delta sent as text", () => {
    expect(
      parseSessionEvents([
        {
          id: EVENT_ID,
          event_id: "mb-1",
          tenant_id: TENANT_A,
          op: "consume",
          outcome: "applied",
          amount: null,
          delta: "-1",
          base_limit: 100,
          base_used: 5,
          topup_balance: 3,
          topup_used: 0,
          remaining: "98",
          created_at: "2026-12-02T07:00:00.000Z",
        },
      ]),
    ).toEqual([
      {
        id: EVENT_ID,
        eventId: "mb-1",
        tenantId: TENANT_A,
        op: "consume",
        outcome: "applied",
        amount: null,
        delta: -1,
        baseLimit: 100,
        baseUsed: 5,
        topupBalance: 3,
        topupUsed: 0,
        remaining: 98,
        createdAt: "2026-12-02T07:00:00.000Z",
      },
    ]);
  });

  it("rejects an op that the ledger does not store", () => {
    expect(() =>
      parseSessionEvents([
        {
          id: EVENT_ID,
          event_id: "mb-1",
          tenant_id: TENANT_A,
          op: "plan_sync",
          outcome: "applied",
          amount: null,
          delta: 0,
          base_limit: 0,
          base_used: 0,
          topup_balance: 0,
          topup_used: 0,
          remaining: 0,
          created_at: "2026-12-02T07:00:00.000Z",
        },
      ]),
    ).toThrow("Invalid op");
  });
});

describe("nameSessionEvents", () => {
  it("uses the tenant name and falls back to the tenant id", () => {
    const [named, unknown] = nameSessionEvents(
      [
        {
          id: EVENT_ID,
          eventId: "mb-1",
          tenantId: TENANT_A,
          op: "set_base",
          outcome: "applied",
          amount: 100,
          delta: 100,
          baseLimit: 100,
          baseUsed: 0,
          topupBalance: 0,
          topupUsed: 0,
          remaining: 100,
          createdAt: "2026-12-02T07:00:00.000Z",
        },
        {
          id: "55555555-5555-4555-8555-555555555555",
          eventId: "mb-2",
          tenantId: TENANT_B,
          op: "consume",
          outcome: "exhausted",
          amount: null,
          delta: 0,
          baseLimit: 1,
          baseUsed: 1,
          topupBalance: 0,
          topupUsed: 0,
          remaining: 0,
          createdAt: "2026-12-02T08:00:00.000Z",
        },
      ],
      [label(TENANT_A, "Acme")],
    );
    expect(named?.tenantName).toBe("Acme");
    expect(unknown?.tenantName).toBe(TENANT_B);
  });
});
