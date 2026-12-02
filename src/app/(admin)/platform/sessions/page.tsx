import { MetricCard } from "@/components/admin/metric-card";
import { PageHeader } from "@/components/admin/page-header";
import { SessionOverviewTable } from "@/components/admin/session-tables";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { bangkokSessionMonth } from "@/lib/sessionMonth";
import { loadSessionOverview } from "@/lib/services/platformAiSessionService";

export default async function SessionOverviewPage() {
  const overview = await loadSessionOverview(bangkokSessionMonth(new Date()));
  return (
    <>
      <PageHeader title="Platform Overview" description="ภาพรวม tenant และยอด AI session ที่ใช้ไปแล้ว" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <MetricCard title="Total Tenants" value={overview.totalTenants} />
        <MetricCard title="Active Tenants" value={overview.activeTenants} />
        <MetricCard title="Sessions Used" value={overview.totals.sessionsUsed} description={`${overview.totals.provisioned} provisioned`} />
        <MetricCard title="Base Remaining" value={overview.totals.baseRemaining} />
        <MetricCard title="Topup Balance" value={overview.totals.topupBalance} />
      </div>
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Top Tenants by Sessions Used</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <SessionOverviewTable rows={overview.topTenants} />
        </CardContent>
      </Card>
    </>
  );
}
