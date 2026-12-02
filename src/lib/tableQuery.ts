export type SortDirection = "asc" | "desc";

export type ColumnFilter =
  | { columnId: string; kind: "contains"; value: string }
  | { columnId: string; kind: "oneOf"; values: readonly string[] }
  | { columnId: string; kind: "after"; day: string | null };

export function applyColumnFilters<Row>(
  rows: readonly Row[],
  filters: readonly ColumnFilter[],
  read: (row: Row, columnId: string) => { text: string; day: string | null },
): Row[] {
  const active = filters.filter(filterIsActive);
  if (active.length === 0) return [...rows];
  return rows.filter((row) => active.every((filter) => rowMatchesFilter(row, filter, read)));
}

function filterIsActive(filter: ColumnFilter): boolean {
  if (filter.kind === "contains") return filter.value.trim() !== "";
  if (filter.kind === "oneOf") return filter.values.length > 0;
  return filter.day !== null;
}

function rowMatchesFilter<Row>(
  row: Row,
  filter: ColumnFilter,
  read: (row: Row, columnId: string) => { text: string; day: string | null },
): boolean {
  const value = read(row, filter.columnId);
  if (filter.kind === "contains") return value.text.toLowerCase().includes(filter.value.trim().toLowerCase());
  if (filter.kind === "oneOf") return filter.values.includes(value.text);
  return value.day !== null && filter.day !== null && value.day > filter.day;
}

export function sortRows<Row>(
  rows: readonly Row[],
  valueOf: (row: Row) => string | number | null,
  direction: SortDirection,
): Row[] {
  return [...rows].sort((left, right) => compareSortValues(valueOf(left), valueOf(right), direction));
}

function compareSortValues(
  left: string | number | null,
  right: string | number | null,
  direction: SortDirection,
): number {
  if (left === null && right === null) return 0;
  if (left === null) return 1;
  if (right === null) return -1;

  const difference =
    typeof left === "number" && typeof right === "number"
      ? left - right
      : String(left).localeCompare(String(right), undefined, { numeric: true, sensitivity: "base" });

  return direction === "asc" ? difference : -difference;
}
