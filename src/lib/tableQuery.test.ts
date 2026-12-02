import { describe, expect, it } from "vitest";
import { applyColumnFilters, describeFilter, filterByOptions, filterRows, sortRows, type ColumnFilter } from "./tableQuery";

const rows = [
  { name: "Cedar", used: 9 },
  { name: "Acme", used: 2 },
  { name: "Bright", used: null as number | null },
];

describe("describeFilter", () => {
  it("names every searchable column", () => {
    expect(describeFilter(["Tenant", "Sessions Used", "Base Limit"])).toBe(
      "Filter by Tenant, Sessions Used, or Base Limit",
    );
  });

  it("keeps a single column readable", () => {
    expect(describeFilter(["Tenant"])).toBe("Filter by Tenant");
  });
});

describe("filterByOptions", () => {
  const events = [
    { op: "consume", outcome: "applied" },
    { op: "consume", outcome: "exhausted" },
    { op: "set_base", outcome: "applied" },
  ];

  it("returns every row when nothing is selected", () => {
    expect(filterByOptions(events, { op: [] }, (row, columnId) => row[columnId as "op" | "outcome"])).toEqual(events);
  });

  it("keeps rows that match every selected column", () => {
    expect(
      filterByOptions(
        events,
        { op: ["consume"], outcome: ["applied", "exhausted"] },
        (row, columnId) => row[columnId as "op" | "outcome"],
      ),
    ).toEqual([events[0], events[1]]);
  });

  it("does not change the source array", () => {
    const source = [...events];
    filterByOptions(source, { op: ["set_base"] }, (row) => row.op);
    expect(source).toEqual(events);
  });
});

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

describe("filterRows", () => {
  it("returns every row when the query is blank", () => {
    expect(filterRows(rows, "  ", (row) => row.name)).toEqual(rows);
  });

  it("matches any column text without case sensitivity", () => {
    expect(filterRows(rows, "AC", (row) => `${row.name} ${row.used ?? ""}`).map((row) => row.name)).toEqual(["Acme"]);
  });

  it("does not change the source array", () => {
    const source = [...rows];
    filterRows(source, "cedar", (row) => row.name);
    expect(source).toEqual(rows);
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
