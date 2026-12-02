import { PageHeader } from "@/components/admin/page-header";
import { SessionTenantsTable } from "@/components/admin/session-tables";
import { Card, CardContent } from "@/components/ui/card";
import { bangkokSessionMonth } from "@/lib/sessionMonth";
import { loadSessionTenantRows } from "@/lib/services/platformAiSessionService";

export default async function SessionTenantsPage() {
  const tenants = await loadSessionTenantRows(bangkokSessionMonth(new Date()));
  return (
    <>
      <PageHeader
        title="Tenant Management"
        description="รายการ tenant เหมือนเดิม โดยคอลัมน์การใช้แสดงยอด AI session"
      />
      <Card>
        <CardContent className="p-0">
          <SessionTenantsTable rows={tenants} />
        </CardContent>
      </Card>
    </>
  );
}
