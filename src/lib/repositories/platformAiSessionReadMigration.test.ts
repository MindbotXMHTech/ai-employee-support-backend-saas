import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const migrationPath = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../../supabase/migrations/0012_platform_ai_session_reads.sql",
);

function stripComments(sql: string): string {
  return sql.replace(/--.*$/gm, "");
}

describe("0012_platform_ai_session_reads", () => {
  const lower = stripComments(readFileSync(migrationPath, "utf8")).toLowerCase();

  it("reads the quota and event tables through security definer functions", () => {
    expect(lower).toMatch(/from public\.tenant_ai_session_quota q/);
    expect(lower).toMatch(/from public\.ai_session_events e/);
    expect(lower.match(/security definer/g)).toHaveLength(2);
    expect(lower.match(/set search_path = ''/g)).toHaveLength(2);
  });

  it("returns the stored quota columns and the stored event columns", () => {
    const quotas = lower.slice(lower.indexOf("function public.list_ai_session_quotas"), lower.indexOf("function public.list_ai_session_events"));
    expect(quotas).toMatch(/tenant_id uuid/);
    expect(quotas).toMatch(/base_limit integer/);
    expect(quotas).toMatch(/base_used integer/);
    expect(quotas).toMatch(/topup_balance integer/);
    expect(quotas).toMatch(/topup_used integer/);
    expect(quotas).toMatch(/updated_at timestamptz/);
    expect(quotas).not.toMatch(/estimated_cost|monthly_message_limit|documents/);

    const events = lower.slice(lower.indexOf("function public.list_ai_session_events"));
    for (const column of [
      "id uuid",
      "event_id text",
      "tenant_id uuid",
      "op text",
      "outcome text",
      "amount integer",
      "delta bigint",
      "base_limit integer",
      "base_used integer",
      "topup_balance integer",
      "topup_used integer",
      "remaining bigint",
      "created_at timestamptz",
    ]) {
      expect(events).toContain(column);
    }
  });

  it("caps the event page at 100 rows", () => {
    expect(lower).toMatch(/limit least\(greatest\(coalesce\(p_limit, 50\), 1\), 100\)/);
  });

  it("indexes events for the newest-first page", () => {
    expect(lower).toMatch(/create index ai_session_events_created_at_idx[\s\S]*\(created_at desc, id desc\)/);
  });

  it("lets only service_role execute the reads", () => {
    expect(lower).toMatch(/revoke all on function public\.list_ai_session_quotas\(\) from public, anon, authenticated/);
    expect(lower).toMatch(/revoke all on function public\.list_ai_session_events\(integer\) from public, anon, authenticated/);
    expect(lower).toMatch(/grant execute on function public\.list_ai_session_quotas\(\) to service_role/);
    expect(lower).toMatch(/grant execute on function public\.list_ai_session_events\(integer\) to service_role/);
    expect(lower).not.toMatch(/grant select/);
    expect(lower).not.toMatch(/grant execute[^;]*\b(anon|authenticated)\b/);
  });
});
