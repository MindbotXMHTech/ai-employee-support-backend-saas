import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const migrationPath = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../../supabase/migrations/0013_ai_session_balances_as_of.sql",
);

function stripComments(sql: string): string {
  return sql.replace(/--.*$/gm, "");
}

describe("0013_ai_session_balances_as_of", () => {
  const lower = stripComments(readFileSync(migrationPath, "utf8")).toLowerCase();

  it("returns the latest balance per tenant before the cutoff", () => {
    expect(lower).toMatch(/select distinct on \(e\.tenant_id\)/);
    expect(lower).toMatch(/where e\.created_at < p_before/);
    expect(lower).toMatch(/order by e\.tenant_id, e\.created_at desc, e\.id desc/);
    expect(lower).toMatch(/from public\.ai_session_events e/);
    for (const column of [
      "tenant_id uuid",
      "base_limit integer",
      "base_used integer",
      "topup_balance integer",
      "topup_used integer",
      "updated_at timestamptz",
    ]) {
      expect(lower).toContain(column);
    }
    expect(lower).not.toMatch(/estimated_cost|monthly_message_limit|documents/);
  });

  it("rejects a missing cutoff", () => {
    expect(lower).toMatch(/if p_before is null then/);
    expect(lower).toMatch(/raise exception 'p_before is required'/);
  });

  it("indexes the lookup and stays a security definer read", () => {
    expect(lower).toMatch(
      /create index ai_session_events_tenant_created_idx[\s\S]*\(tenant_id, created_at desc, id desc\)/,
    );
    expect(lower.match(/security definer/g)).toHaveLength(1);
    expect(lower.match(/set search_path = ''/g)).toHaveLength(1);
  });

  it("lets only service_role execute the read", () => {
    expect(lower).toMatch(
      /revoke all on function public\.list_ai_session_balances_as_of\(timestamptz\) from public, anon, authenticated/,
    );
    expect(lower).toMatch(/grant execute on function public\.list_ai_session_balances_as_of\(timestamptz\) to service_role/);
    expect(lower).not.toMatch(/grant select/);
    expect(lower).not.toMatch(/grant execute[^;]*\b(anon|authenticated)\b/);
  });
});
