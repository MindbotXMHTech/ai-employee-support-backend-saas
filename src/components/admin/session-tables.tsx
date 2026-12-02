"use client";

import Link from "next/link";
import { DataTable } from "@/components/admin/data-table";
import { DeleteTenantButton } from "@/components/admin/delete-tenant-button";
import { Button } from "@/components/ui/button";
import { AI_SESSION_EVENT_OPS, AI_SESSION_EVENT_OUTCOMES, computeSessionAvailability, sessionsUsed } from "@/lib/domain/aiSessionQuota";
import type { NamedSessionEvent, SessionTenantView } from "@/lib/platformAiSession";
import { formatShortTimestamp } from "@/lib/sessionMonth";

const missing = "—";

function quotaNumber(value: number | null): string {
  return value === null ? missing : String(value);
}

export function SessionOverviewTable({ rows }: { rows: SessionTenantView[] }) {
  return (
    <DataTable
      rows={rows}
      getRowId={(row) => row.id}
      defaultSort={{ id: "used", direction: "desc" }}
      columns={[
        {
          id: "tenant",
          header: "Tenant",
          cell: (row) => <span className="font-medium">{row.name}</span>,
          text: (row) => row.name,
          sortValue: (row) => row.name,
        },
        {
          id: "used",
          header: "Sessions Used",
          valueKind: "number",
          firstDirection: "desc",
          cell: (row) => quotaNumber(row.quota ? sessionsUsed({ base_used: row.quota.baseUsed, topup_used: row.quota.topupUsed }) : null),
          text: (row) => quotaNumber(row.quota ? sessionsUsed({ base_used: row.quota.baseUsed, topup_used: row.quota.topupUsed }) : null),
          sortValue: (row) => (row.quota ? sessionsUsed({ base_used: row.quota.baseUsed, topup_used: row.quota.topupUsed }) : null),
        },
        {
          id: "baseLimit",
          header: "Base Limit",
          valueKind: "number",
          firstDirection: "desc",
          cell: (row) => quotaNumber(row.quota?.baseLimit ?? null),
          text: (row) => quotaNumber(row.quota?.baseLimit ?? null),
          sortValue: (row) => row.quota?.baseLimit ?? null,
        },
        {
          id: "topupBalance",
          header: "Topup Balance",
          valueKind: "number",
          firstDirection: "desc",
          cell: (row) => quotaNumber(row.quota?.topupBalance ?? null),
          text: (row) => quotaNumber(row.quota?.topupBalance ?? null),
          sortValue: (row) => row.quota?.topupBalance ?? null,
        },
      ]}
    />
  );
}

export function SessionTenantsTable({ rows }: { rows: SessionTenantView[] }) {
  return (
    <DataTable
      rows={rows}
      getRowId={(row) => row.id}
      columns={[
        {
          id: "name",
          header: "Name",
          cell: (row) => <span className="font-medium">{row.name}</span>,
          text: (row) => row.name,
          sortValue: (row) => row.name,
        },
        {
          id: "slug",
          header: "Workspace ID",
          cell: (row) => row.slug,
          text: (row) => row.slug,
          sortValue: (row) => row.slug,
        },
        {
          id: "code",
          header: "Company Code",
          cell: (row) => <span className="font-mono">{row.companyCode ?? missing}</span>,
          text: (row) => row.companyCode ?? "",
          sortValue: (row) => row.companyCode,
        },
        {
          id: "base",
          header: "Base",
          valueKind: "number",
          firstDirection: "desc",
          cell: (row) => (row.quota ? `${row.quota.baseUsed}/${row.quota.baseLimit}` : missing),
          text: (row) => (row.quota ? `${row.quota.baseUsed}/${row.quota.baseLimit}` : ""),
          sortValue: (row) => row.quota?.baseUsed ?? null,
        },
        {
          id: "topupBalance",
          header: "Topup Balance",
          valueKind: "number",
          firstDirection: "desc",
          cell: (row) => quotaNumber(row.quota?.topupBalance ?? null),
          text: (row) => quotaNumber(row.quota?.topupBalance ?? null),
          sortValue: (row) => row.quota?.topupBalance ?? null,
        },
        {
          id: "topupUsed",
          header: "Topup Used",
          valueKind: "number",
          firstDirection: "desc",
          cell: (row) => quotaNumber(row.quota?.topupUsed ?? null),
          text: (row) => quotaNumber(row.quota?.topupUsed ?? null),
          sortValue: (row) => row.quota?.topupUsed ?? null,
        },
        {
          id: "manage",
          header: "Manage",
          cell: (row) => (
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href={`/platform/tenants/${row.id}`}>Open</Link>
              </Button>
              <DeleteTenantButton tenantId={row.id} tenantName={row.name} />
            </div>
          ),
          text: () => "",
          searchable: false,
        },
      ]}
    />
  );
}

export function SessionUsageTable({ rows }: { rows: SessionTenantView[] }) {
  return (
    <DataTable
      rows={rows}
      getRowId={(row) => row.id}
      columns={[
        {
          id: "tenant",
          header: "Tenant",
          cell: (row) => <span className="font-medium">{row.name}</span>,
          text: (row) => row.name,
          sortValue: (row) => row.name,
        },
        numberColumn<SessionTenantView>("baseUsed", "Base Used", (row) => row.quota?.baseUsed ?? null),
        numberColumn<SessionTenantView>("baseLimit", "Base Limit", (row) => row.quota?.baseLimit ?? null),
        numberColumn<SessionTenantView>("topupBalance", "Topup Balance", (row) => row.quota?.topupBalance ?? null),
        numberColumn<SessionTenantView>("topupUsed", "Topup Used", (row) => row.quota?.topupUsed ?? null),
        numberColumn<SessionTenantView>("remaining", "Remaining", (row) => remainingOf(row)),
        {
          id: "updated",
          header: "Updated",
          valueKind: "date",
          cell: (row) => (row.quota ? formatShortTimestamp(row.quota.updatedAt) : missing),
          text: (row) => (row.quota ? formatShortTimestamp(row.quota.updatedAt) : ""),
          sortValue: (row) => row.quota?.updatedAt ?? null,
        },
      ]}
    />
  );
}

export function SessionAuditTable({ rows }: { rows: NamedSessionEvent[] }) {
  return (
    <DataTable
      rows={rows}
      getRowId={(row) => row.id}
      defaultSort={{ id: "created", direction: "desc" }}
      columns={[
        {
          id: "created",
          header: "Created",
          valueKind: "date",
          firstDirection: "desc",
          cell: (row) => formatShortTimestamp(row.createdAt),
          text: (row) => formatShortTimestamp(row.createdAt),
          sortValue: (row) => row.createdAt,
        },
        {
          id: "tenant",
          header: "Tenant",
          cell: (row) => row.tenantName,
          text: (row) => row.tenantName,
          sortValue: (row) => row.tenantName,
        },
        {
          id: "op",
          header: "Op",
          cell: (row) => row.op,
          text: (row) => row.op,
          sortValue: (row) => row.op,
          options: AI_SESSION_EVENT_OPS,
        },
        {
          id: "outcome",
          header: "Outcome",
          cell: (row) => row.outcome,
          text: (row) => row.outcome,
          sortValue: (row) => row.outcome,
          options: AI_SESSION_EVENT_OUTCOMES,
        },
        numberColumn<NamedSessionEvent>("amount", "Amount", (row) => row.amount),
        numberColumn<NamedSessionEvent>("delta", "Delta", (row) => row.delta),
        numberColumn<NamedSessionEvent>("baseUsed", "Base Used", (row) => row.baseUsed),
        numberColumn<NamedSessionEvent>("baseLimit", "Base Limit", (row) => row.baseLimit),
        numberColumn<NamedSessionEvent>("topupBalance", "Topup Balance", (row) => row.topupBalance),
        numberColumn<NamedSessionEvent>("topupUsed", "Topup Used", (row) => row.topupUsed),
        numberColumn<NamedSessionEvent>("remaining", "Remaining", (row) => row.remaining),
        {
          id: "event",
          header: "Event",
          cell: (row) => <span className="font-mono text-xs">{row.eventId}</span>,
          text: (row) => row.eventId,
          sortValue: (row) => row.eventId,
          className: "font-mono text-xs",
        },
      ]}
    />
  );
}

function numberColumn<Row>(
  id: string,
  header: string,
  value: (row: Row) => number | null,
): {
  id: string;
  header: string;
  firstDirection: "desc";
  valueKind: "number";
  cell: (row: Row) => string;
  text: (row: Row) => string;
  sortValue: (row: Row) => number | null;
} {
  return {
    id,
    header,
    firstDirection: "desc",
    valueKind: "number",
    cell: (row) => quotaNumber(value(row)),
    text: (row) => quotaNumber(value(row)),
    sortValue: value,
  };
}

function remainingOf(row: SessionTenantView): number | null {
  if (!row.quota) return null;
  return computeSessionAvailability({
    base_limit: row.quota.baseLimit,
    base_used: row.quota.baseUsed,
    topup_balance: row.quota.topupBalance,
  }).remaining;
}
