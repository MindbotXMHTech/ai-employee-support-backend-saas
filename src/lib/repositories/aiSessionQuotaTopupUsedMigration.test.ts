import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const migrationPath = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../../supabase/migrations/0014_get_ai_session_quota_topup_used.sql",
);

function stripComments(sql: string): string {
  return sql.replace(/--.*$/gm, "");
}

describe("0014_get_ai_session_quota_topup_used", () => {
  const lower = stripComments(readFileSync(migrationPath, "utf8")).toLowerCase();

  it("drops the old read and creates it with topup_used", () => {
    expect(lower).toMatch(/drop function public\.get_ai_session_quota\(uuid\)/);
    expect(lower).toMatch(/create function public\.get_ai_session_quota\(tenant_id uuid\)/);
    expect(lower).toMatch(/topup_used integer/);
    expect(lower).toMatch(/select q\.base_limit, q\.base_used, q\.topup_balance, q\.topup_used, q\.updated_at/);
  });

  it("keeps the null tenant guard and the locked-down definer", () => {
    expect(lower).toMatch(/raise exception 'tenant_id is required' using errcode = '22023'/);
    expect(lower).toMatch(/security definer/);
    expect(lower).toMatch(/set search_path = ''/);
  });

  it("lets only service_role execute the read", () => {
    expect(lower).toMatch(/revoke all on function public\.get_ai_session_quota\(uuid\) from public, anon, authenticated/);
    expect(lower).toMatch(/grant execute on function public\.get_ai_session_quota\(uuid\) to service_role/);
    expect(lower).not.toMatch(/grant execute[^;]*\b(anon|authenticated)\b/);
  });

  it("only reads", () => {
    expect(lower).not.toMatch(/\binsert\b/);
    expect(lower).not.toMatch(/\bupdate\b/);
    expect(lower).not.toMatch(/create policy/);
  });
});
