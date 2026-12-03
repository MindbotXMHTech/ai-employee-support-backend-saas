import { describe, expect, it } from "vitest";
import { applyColumnFilters, sortRows, type ColumnFilter } from "./tableQuery";

const rows = [
  { name: "Cedar", used: 9 },
  { name: "Acme", used: 2 },
  { name: "Bright", used: null as number | null },
];

describe("applyColumnFilters", () => {
  const events = [
    { op: "consume", day: "2026-12-02" },
    { op: "set_base", day: "2026-11-04" },
  ];
  const read = (row: (typeof events)[number]) => ({ text: row.op, day: row.day });

  it("keeps every row until a chip has a value", () => {
    const filters: ColumnFilter[] = [
      { columnId: "op", kind: "contains", value: "  " },
      { columnId: "created", kind: "after", day: null },
    ];
    expect(applyColumnFilters(events, filters, read)).toEqual(events);
  });

  it("requires every chip to match", () => {
    const filters: ColumnFilter[] = [
      { columnId: "op", kind: "oneOf", values: ["consume", "reset_base"] },
      { columnId: "created", kind: "after", day: "2026-12-01" },
    ];
    expect(applyColumnFilters(events, filters, read)).toEqual([events[0]]);
  });
});

describe("sortRows", () => {
  it("sorts numbers descending and leaves nulls last", () => {
    expect(sortRows(rows, (row) => row.used, "desc").map((row) => row.name)).toEqual(["Cedar", "Acme", "Bright"]);
  });

  it("sorts text ascending", () => {
    expect(sortRows(rows, (row) => row.name, "asc").map((row) => row.name)).toEqual(["Acme", "Bright", "Cedar"]);
  });

  it("does not change the source array", () => {
    const source = [...rows];
    sortRows(source, (row) => row.name, "asc");
    expect(source.map((row) => row.name)).toEqual(["Cedar", "Acme", "Bright"]);
  });
});
