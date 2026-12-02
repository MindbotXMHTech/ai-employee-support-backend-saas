import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const migrationPath = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../../supabase/migrations/0012_ai_session_period_usage.sql",
);

describe("0012_ai_session_period_usage", () => {
  const sql = readFileSync(migrationPath, "utf8");
  const body = sql.toLowerCase();

  it("reads applied consumes inside the Bangkok window and does not write", () => {
    expect(body).toContain("security definer");
    expect(body).toContain("set search_path = ''");
    expect(body).toContain("e.op = 'consume'");
    expect(body).toContain("e.outcome = 'applied'");
    expect(body).toContain("at time zone 'asia/bangkok'");
    expect(body).toContain("p_date_to + 1");
    expect(body).not.toContain("insert into");
    expect(body).not.toContain("update public.");
  });

  it("takes base_limit from the latest applied set_base or reset_base before the window ends", () => {
    expect(body).toContain("e.op in ('set_base', 'reset_base')");
    expect(body).toContain("order by e.created_at desc, e.id desc");
    expect(body).toContain("tenant_ai_session_quota");
  });

  it("grants execute to service_role only", () => {
    expect(body).toContain(
      "revoke all on function public.get_ai_session_period_usage(uuid, date, date) from public, anon, authenticated",
    );
    expect(body).toContain(
      "grant execute on function public.get_ai_session_period_usage(uuid, date, date) to service_role",
    );
    expect(body).not.toContain("grant execute on function public.get_ai_session_period_usage(uuid, date, date) to anon");
    expect(body).not.toContain("create policy");
  });
});
