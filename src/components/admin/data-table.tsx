"use client";

import { useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ChevronDown } from "lucide-react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { columnDay, TableFilterBar, type FilterColumn } from "@/components/admin/table-filter-bar";
import { cn } from "@/lib/utils";
import { applyColumnFilters, sortRows, type ColumnFilter, type SortDirection } from "@/lib/tableQuery";

export type DataColumn<Row> = {
  id: string;
  header: string;
  cell: (row: Row) => ReactNode;
  text: (row: Row) => string;
  sortValue?: (row: Row) => string | number | null;
  /** Shown beside the column name in the sort menu. Date columns open a calendar in the filter bar. */
  valueKind?: "text" | "number" | "date";
  firstDirection?: SortDirection;
  className?: string;
  searchable?: boolean;
  options?: readonly string[];
};

export function DataTable<Row>({
  rows,
  columns,
  getRowId,
  defaultSort,
}: {
  rows: Row[];
  columns: Array<DataColumn<Row>>;
  getRowId: (row: Row) => string;
  defaultSort?: { id: string; direction: SortDirection };
}) {
  const [sort, setSort] = useState(defaultSort ?? null);
  const [filters, setFilters] = useState<ColumnFilter[]>([]);
  const filtered = applyColumnFilters(rows, filters, (row, columnId) => {
    const column = columns.find((item) => item.id === columnId);
    const sorted = column?.sortValue?.(row);
    return {
      text: column?.text(row) ?? "",
      day: columnDay(typeof sorted === "string" ? sorted : null),
    };
  });
  const activeColumn = columns.find((column) => column.id === sort?.id && column.sortValue);
  const visible = sort && activeColumn?.sortValue ? sortRows(filtered, activeColumn.sortValue, sort.direction) : filtered;

  function chooseSort(column: DataColumn<Row>, direction: SortDirection) {
    if (!column.sortValue) return;
    setSort({ id: column.id, direction });
  }

  return (
    <>
      <TableFilterBar columns={filterColumns(columns)} filters={filters} onChange={setFilters} />
      <Table>
        <TableHeader>
          <TableRow>
            {columns.map((column) => {
              const active = sort?.id === column.id;
              return (
                <TableHead key={column.id} aria-sort={active ? (sort.direction === "asc" ? "ascending" : "descending") : "none"} className={column.className}>
                  {column.sortValue ? (
                    <ColumnMenu
                      header={column.header}
                      activeDirection={active ? sort.direction : null}
                      onSort={(direction) => chooseSort(column, direction)}
                    />
                  ) : (
                    column.header
                  )}
                </TableHead>
              );
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {visible.length === 0 ? (
            <TableRow>
              <TableCell colSpan={columns.length} className="text-slate-500">
                No matching rows
              </TableCell>
            </TableRow>
          ) : (
            visible.map((row) => (
              <TableRow key={getRowId(row)}>
                {columns.map((column) => (
                  <TableCell key={column.id} className={column.className}>
                    {column.cell(row)}
                  </TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </>
  );
}

function filterColumns<Row>(columns: Array<DataColumn<Row>>): FilterColumn[] {
  return columns
    .filter((column) => column.searchable !== false)
    .map((column) => ({
      id: column.id,
      header: column.header,
      kind: column.options && column.options.length > 0 ? "select" : column.valueKind === "date" ? "date" : column.valueKind === "number" ? "number" : "text",
      options: column.options,
    }));
}

function ColumnMenu({
  header,
  activeDirection,
  onSort,
}: {
  header: string;
  activeDirection: SortDirection | null;
  onSort: (direction: SortDirection) => void;
}) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className="inline-flex items-center gap-1 text-left text-sm font-medium text-slate-700">
        <span>{header}</span>
        <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="start" sideOffset={6} className="z-50 min-w-52 rounded-md border border-slate-200 bg-white p-1 shadow-lg">
          <SortItem label="Sort Ascending" active={activeDirection === "asc"} onSelect={() => onSort("asc")}>
            <ArrowUp className="h-4 w-4" />
          </SortItem>
          <SortItem label="Sort Descending" active={activeDirection === "desc"} onSelect={() => onSort("desc")}>
            <ArrowDown className="h-4 w-4" />
          </SortItem>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function SortItem({
  label,
  active,
  onSelect,
  children,
}: {
  label: string;
  active: boolean;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <DropdownMenu.Item
      onSelect={onSelect}
      className={cn(
        "flex cursor-pointer items-center gap-2 rounded-sm px-2 py-2 text-sm outline-none data-[highlighted]:bg-slate-100",
        active ? "bg-slate-100 text-slate-950" : "text-slate-700",
      )}
    >
      {children}
      {label}
    </DropdownMenu.Item>
  );
}

