import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { jsonRequest } from "@/test/mockNextRequest";

const createPartnerTenantOnboarding = vi.hoisted(() => vi.fn());
const syncTenantPlanFromPartner = vi.hoisted(() => vi.fn());
const revokePartnerProvisionedTenantByCompanyCode = vi.hoisted(() => vi.fn());
const applyPartnerAiSessionOp = vi.hoisted(() => vi.fn());

const ADDRESS_CAP = 30;
const COMPANY_CAP = 10;
const secret = "partner-provision-secret-value-32b!!";
const headerName = "x-tenant-provision-secret";

type Post = (request: NextRequest) => Promise<Response>;

interface RouteCase {
  name: string;
  url: string;
  body: Record<string, unknown>;
  service: ReturnType<typeof vi.fn>;
  post: (loaded: LoadedRoutes) => Post;
}

interface LoadedRoutes {
  provision: Post;
  sync: Post;
  revoke: Post;
  ai: Post;
}

const provisionBody = {
  company_code: "ACME01",
  name: "Acme",
  quota: 500,
  admin_email: "a@ex.com",
  admin_display_name: "Admin",
};

const syncBody = {
  company_code: "ACME01",
  quota: 500,
  event_id: "evt-1",
};

const revokeBody = {
  company_code: "ACME01",
  event_id: "evt-1",
};

const aiBody = {
  company_code: "ACME01",
  op: "set_base",
  amount: 10,
  event_id: "evt-1",
};

function authHeaders(ip: string, withSecret: boolean): Record<string, string> {
  return {
    "x-forwarded-for": ip,
    [headerName]: withSecret ? secret : "wrong-provision-secret",
  };
}

function invalidJsonRequest(url: string, ip: string) {
  return new NextRequest(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...authHeaders(ip, true),
    },
    body: "{",
  });
}

async function loadRoutes(): Promise<LoadedRoutes> {
  vi.doMock("@/lib/services/tenantService", () => ({
    createPartnerTenantOnboarding,
    syncTenantPlanFromPartner,
    revokePartnerProvisionedTenantByCompanyCode,
    TenantCompanyCodeNotFoundError: class TenantCompanyCodeNotFoundError extends Error {},
    PartnerTenantRevokeForbiddenError: class PartnerTenantRevokeForbiddenError extends Error {},
  }));
  vi.doMock("@/lib/services/partnerAiSessionService", () => ({
    applyPartnerAiSessionOp,
    PartnerEventIdConflictError: class PartnerEventIdConflictError extends Error {},
  }));

  const provision = await import("./route");
  const sync = await import("./sync-plan/route");
  const revoke = await import("./revoke/route");
  const ai = await import("./ai-sessions/route");
  const rateLimit = await import("@/lib/api/partnerRateLimit");
  rateLimit.resetPartnerProvisionRateLimitsForTests();

  return {
    provision: provision.POST,
    sync: sync.POST,
    revoke: revoke.POST,
    ai: ai.POST,
  };
}

const routes: RouteCase[] = [
  {
    name: "POST /api/v1/partner/tenants",
    url: "http://localhost/api/v1/partner/tenants",
    body: provisionBody,
    service: createPartnerTenantOnboarding,
    post: (loaded) => loaded.provision,
  },
  {
    name: "POST /api/v1/partner/tenants/sync-plan",
    url: "http://localhost/api/v1/partner/tenants/sync-plan",
    body: syncBody,
    service: syncTenantPlanFromPartner,
    post: (loaded) => loaded.sync,
  },
  {
    name: "POST /api/v1/partner/tenants/revoke",
    url: "http://localhost/api/v1/partner/tenants/revoke",
    body: revokeBody,
    service: revokePartnerProvisionedTenantByCompanyCode,
    post: (loaded) => loaded.revoke,
  },
  {
    name: "POST /api/v1/partner/tenants/ai-sessions",
    url: "http://localhost/api/v1/partner/tenants/ai-sessions",
    body: aiBody,
    service: applyPartnerAiSessionOp,
    post: (loaded) => loaded.ai,
  },
];

describe("partner routes count failed requests toward the address cap", () => {
  beforeEach(() => {
    vi.stubEnv("TENANT_PROVISION_SECRET", secret);
    vi.resetModules();
    createPartnerTenantOnboarding.mockReset();
    syncTenantPlanFromPartner.mockReset();
    revokePartnerProvisionedTenantByCompanyCode.mockReset();
    applyPartnerAiSessionOp.mockReset();
    createPartnerTenantOnboarding.mockResolvedValue({
      tenant: { id: "t1", name: "Acme", monthly_message_limit: 500, status: "active" },
      companyCode: { code: "ACME01" },
      admin_email: "a@ex.com",
      admin_display_name: "Admin",
    });
    syncTenantPlanFromPartner.mockResolvedValue({
      tenant: { id: "t1", monthly_message_limit: 500, status: "active" },
      companyCode: { code: "ACME01" },
      idempotent: false,
    });
    revokePartnerProvisionedTenantByCompanyCode.mockResolvedValue({
      code: "REVOKED",
      idempotent: false,
      tenant_id: "t1",
    });
    applyPartnerAiSessionOp.mockResolvedValue({
      idempotent: false,
      companyCode: "ACME01",
      op: "set_base",
      base_limit: 10,
      base_used: 0,
      topup_balance: 0,
      remaining: 10,
    });
  });

  afterEach(() => {
    vi.resetModules();
    vi.unstubAllEnvs();
    vi.doUnmock("@/lib/services/tenantService");
    vi.doUnmock("@/lib/services/partnerAiSessionService");
  });

  describe.each(routes)("$name", (route) => {
    it("returns 429 after 30 wrong secrets from one address", async () => {
      const loaded = await loadRoutes();
      const post = route.post(loaded);
      const send = () => post(jsonRequest(route.url, route.body, authHeaders("203.0.113.10", false)));

      const accepted: number[] = [];
      for (let i = 0; i < ADDRESS_CAP; i++) accepted.push((await send()).status);
      const blocked = await send();

      expect(accepted).toEqual(Array(ADDRESS_CAP).fill(401));
      expect(blocked.status).toBe(429);
      await expect(blocked.json()).resolves.toMatchObject({ error: { code: "RATE_LIMITED" } });
      expect(route.service).not.toHaveBeenCalled();
    });

    it("returns 429 after 30 invalid JSON bodies from one address", async () => {
      const loaded = await loadRoutes();
      const post = route.post(loaded);
      const send = () => post(invalidJsonRequest(route.url, "203.0.113.20"));

      const accepted: number[] = [];
      for (let i = 0; i < ADDRESS_CAP; i++) accepted.push((await send()).status);
      const blocked = await send();

      expect(accepted).toEqual(Array(ADDRESS_CAP).fill(400));
      expect(blocked.status).toBe(429);
      await expect(blocked.json()).resolves.toMatchObject({ error: { code: "RATE_LIMITED" } });
      expect(route.service).not.toHaveBeenCalled();
    });

    it("returns 429 after 30 schema failures from one address", async () => {
      const loaded = await loadRoutes();
      const post = route.post(loaded);
      const send = () =>
        post(jsonRequest(route.url, { company_code: "no" }, authHeaders("203.0.113.30", true)));

      const accepted: number[] = [];
      for (let i = 0; i < ADDRESS_CAP; i++) accepted.push((await send()).status);
      const blocked = await send();

      expect(accepted).toEqual(Array(ADDRESS_CAP).fill(400));
      expect(blocked.status).toBe(429);
      await expect(blocked.json()).resolves.toMatchObject({ error: { code: "RATE_LIMITED" } });
      expect(route.service).not.toHaveBeenCalled();
    });

    it("rejects a later valid call once failed requests filled the address cap", async () => {
      const loaded = await loadRoutes();
      const post = route.post(loaded);
      for (let i = 0; i < ADDRESS_CAP; i++) {
        const rejected = await post(invalidJsonRequest(route.url, "203.0.113.40"));
        expect(rejected.status).toBe(400);
      }

      const valid = await post(jsonRequest(route.url, route.body, authHeaders("203.0.113.40", true)));

      expect(valid.status).toBe(429);
      await expect(valid.json()).resolves.toMatchObject({ error: { code: "RATE_LIMITED" } });
      expect(route.service).not.toHaveBeenCalled();
    });

    it("counts one accepted request once toward the address cap", async () => {
      const loaded = await loadRoutes();
      const post = route.post(loaded);
      for (let i = 0; i < ADDRESS_CAP; i++) {
        const body = { ...route.body, company_code: `C${String(i).padStart(4, "0")}` };
        const res = await post(jsonRequest(route.url, body, authHeaders("203.0.113.50", true)));
        expect(res.status).toBe(200);
      }

      const blocked = await post(
        jsonRequest(route.url, { ...route.body, company_code: "C9999" }, authHeaders("203.0.113.50", true)),
      );

      expect(blocked.status).toBe(429);
      expect(route.service).toHaveBeenCalledTimes(ADDRESS_CAP);
    });

    it("does not spend the company-code cap on wrong secrets", async () => {
      const loaded = await loadRoutes();
      const post = route.post(loaded);
      for (let i = 0; i < COMPANY_CAP; i++) {
        const rejected = await post(
          jsonRequest(route.url, route.body, authHeaders(`198.51.100.${i}`, false)),
        );
        expect(rejected.status).toBe(401);
      }

      const valid = await post(jsonRequest(route.url, route.body, authHeaders("198.51.100.50", true)));

      expect(valid.status).toBe(200);
      expect(route.service).toHaveBeenCalledTimes(1);
    });

    it("still stops one company code at 10 accepted requests", async () => {
      const loaded = await loadRoutes();
      const post = route.post(loaded);
      for (let i = 0; i < COMPANY_CAP; i++) {
        const res = await post(jsonRequest(route.url, route.body, authHeaders(`198.51.100.${i + 1}`, true)));
        expect(res.status).toBe(200);
      }

      const blocked = await post(jsonRequest(route.url, route.body, authHeaders("198.51.100.80", true)));

      expect(blocked.status).toBe(429);
      await expect(blocked.json()).resolves.toMatchObject({ error: { code: "RATE_LIMITED" } });
      expect(route.service).toHaveBeenCalledTimes(COMPANY_CAP);
    });
  });
});
