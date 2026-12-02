import { MetricCard } from "@/components/admin/metric-card";
import { PageHeader } from "@/components/admin/page-header";
import { SessionUsageTable } from "@/components/admin/session-tables";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { bangkokSessionMonth } from "@/lib/sessionMonth";
import { loadSessionUsage } from "@/lib/services/platformAiSessionService";

export default async function SessionUsagePage() {
  const usage = await loadSessionUsage(bangkokSessionMonth(new Date()));
  return (
    <>
      <PageHeader title="Platform Usage" description="ยอด AI session จาก tenant_ai_session_quota" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard title="Provisioned Tenants" value={usage.totals.provisioned} />
        <MetricCard title="Sessions Used" value={usage.totals.sessionsUsed} />
        <MetricCard title="Base Remaining" value={usage.totals.baseRemaining} />
        <MetricCard title="Topup Balance" value={usage.totals.topupBalance} />
      </div>
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Session Balances</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <SessionUsageTable rows={usage.rows} />
        </CardContent>
      </Card>
    </>
  );
}
