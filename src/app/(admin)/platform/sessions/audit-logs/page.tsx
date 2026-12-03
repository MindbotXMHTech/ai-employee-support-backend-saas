import { PageHeader } from "@/components/admin/page-header";
import { SessionAuditTable } from "@/components/admin/session-tables";
import { Card, CardContent } from "@/components/ui/card";
import { loadSessionEvents } from "@/lib/services/platformAiSessionService";

export default async function SessionAuditPage() {
  const events = await loadSessionEvents();
  return (
    <>
      <PageHeader title="Audit Logs" description="การเรียก AI session จาก ai_session_events 50 รายการล่าสุด" />
      <Card>
        <CardContent className="p-0">
          <SessionAuditTable rows={events} />
        </CardContent>
      </Card>
    </>
  );
}
