"use client";

import { useMemo, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  bangkokCalendarDay,
  bangkokDay,
  bangkokSessionMonth,
  formatCalendarDay,
  sessionMonthCells,
  sessionMonthKey,
  sessionMonthTitle,
  shiftSessionMonth,
  type SessionMonth,
} from "@/lib/sessionMonth";
import type { ColumnFilter } from "@/lib/tableQuery";

export type FilterColumn = {
  id: string;
  header: string;
  kind: "text" | "number" | "date" | "select";
  options?: readonly string[];
};

export function TableFilterBar({
  columns,
  filters,
  onChange,
}: {
  columns: FilterColumn[];
  filters: ColumnFilter[];
  onChange: (filters: ColumnFilter[]) => void;
}) {
  const [query, setQuery] = useState("");
  const [suggesting, setSuggesting] = useState(false);
  const [calendarColumnId, setCalendarColumnId] = useState<string | null>(null);
  const [selectColumnId, setSelectColumnId] = useState<string | null>(null);
  const used = new Set(filters.map((filter) => filter.columnId));
  const needle = query.trim().toLowerCase();
  const suggestions = columns.filter(
    (column) => !used.has(column.id) && (needle === "" || column.header.toLowerCase().includes(needle)),
  );
  const placeholder = filters.length > 0 ? "Add more filters..." : filterPrompt(columns.map((column) => column.header));

  function addColumn(column: FilterColumn) {
    setQuery("");
    setSuggesting(false);
    if (column.kind === "date") {
      onChange([...filters, { columnId: column.id, kind: "after", day: null }]);
      setCalendarColumnId(column.id);
      return;
    }
    if (column.kind === "select") {
      onChange([...filters, { columnId: column.id, kind: "oneOf", values: [] }]);
      setSelectColumnId(column.id);
      return;
    }
    onChange([...filters, { columnId: column.id, kind: "contains", value: "" }]);
  }

  function remove(columnId: string) {
    onChange(filters.filter((filter) => filter.columnId !== columnId));
    if (calendarColumnId === columnId) setCalendarColumnId(null);
    if (selectColumnId === columnId) setSelectColumnId(null);
  }

  function update(next: ColumnFilter) {
    onChange(filters.map((filter) => (filter.columnId === next.columnId ? next : filter)));
  }

  return (
    <div className="relative border-b border-slate-200 p-4">
      <div className="flex min-h-10 flex-wrap items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-1.5">
        <Search className="h-4 w-4 shrink-0 text-slate-400" />
        {filters.map((filter) => {
          const column = columns.find((item) => item.id === filter.columnId);
          if (!column) return null;
          return (
            <FilterChip
              key={filter.columnId}
              column={column}
              filter={filter}
              calendarOpen={calendarColumnId === filter.columnId}
              selectOpen={selectColumnId === filter.columnId}
              onRemove={() => remove(filter.columnId)}
              onChange={update}
              onOpenCalendar={() => {
                setSelectColumnId(null);
                setCalendarColumnId(filter.columnId);
              }}
              onOpenSelect={() => {
                setCalendarColumnId(null);
                setSelectColumnId(filter.columnId);
              }}
              onClosePopover={() => {
                setCalendarColumnId(null);
                setSelectColumnId(null);
              }}
            />
          );
        })}
        <input
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setSuggesting(true);
          }}
          onFocus={() => setSuggesting(true)}
          onBlur={() => window.setTimeout(() => setSuggesting(false), 150)}
          placeholder={placeholder}
          aria-label={placeholder}
          className="min-w-40 flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
        />
      </div>
      {suggesting && suggestions.length > 0 ? (
        <ul className="absolute left-4 top-full z-30 mt-1 min-w-48 rounded-md border border-slate-200 bg-white p-1 shadow-lg">
          {suggestions.map((column) => (
            <li key={column.id}>
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => addColumn(column)}
                className="block w-full rounded-sm px-2 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-100"
              >
                {column.header}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function FilterChip({
  column,
  filter,
  calendarOpen,
  selectOpen,
  onRemove,
  onChange,
  onOpenCalendar,
  onOpenSelect,
  onClosePopover,
}: {
  column: FilterColumn;
  filter: ColumnFilter;
  calendarOpen: boolean;
  selectOpen: boolean;
  onRemove: () => void;
  onChange: (filter: ColumnFilter) => void;
  onOpenCalendar: () => void;
  onOpenSelect: () => void;
  onClosePopover: () => void;
}) {
  return (
    <span className="relative inline-flex h-7 items-center gap-1 rounded-md bg-slate-100 px-2 text-xs text-slate-700">
      <span className="font-medium">{column.header}</span>
      {filter.kind === "after" ? (
        <button type="button" onClick={onOpenCalendar} className="inline-flex items-center gap-1">
          <span className="text-slate-400">&gt;</span>
          <span>{filter.day ? formatCalendarDay(filter.day) : "pick a day"}</span>
        </button>
      ) : null}
      {filter.kind === "oneOf" ? (
        <button type="button" onClick={onOpenSelect} className="max-w-40 truncate">
          {filter.values.length > 0 ? filter.values.join(", ") : "select"}
        </button>
      ) : null}
      {filter.kind === "contains" ? (
        <input
          value={filter.value}
          onChange={(event) => onChange({ ...filter, value: event.target.value })}
          aria-label={`${column.header} contains`}
          className="w-24 bg-transparent outline-none placeholder:text-slate-400"
          placeholder="contains"
        />
      ) : null}
      <button type="button" aria-label={`Remove ${column.header} filter`} onClick={onRemove} className="text-slate-400 hover:text-slate-700">
        <X className="h-3.5 w-3.5" />
      </button>
      {filter.kind === "after" && calendarOpen ? (
        <DayCalendar
          selected={filter.day}
          onCancel={() => {
            if (filter.day === null) onRemove();
            onClosePopover();
          }}
          onApply={(day) => {
            onChange({ ...filter, day });
            onClosePopover();
          }}
        />
      ) : null}
      {filter.kind === "oneOf" && selectOpen ? (
        <ul className="absolute left-0 top-full z-30 mt-1 min-w-44 rounded-md border border-slate-200 bg-white p-1 shadow-lg">
          {(column.options ?? []).map((option) => {
            const checked = filter.values.includes(option);
            return (
              <li key={option}>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...filter,
                      values: checked ? filter.values.filter((value) => value !== option) : [...filter.values, option],
                    })
                  }
                  className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-100"
                >
                  <Check className={cn("h-3.5 w-3.5", checked ? "text-slate-950" : "text-transparent")} />
                  {option}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </span>
  );
}

function DayCalendar({
  selected,
  onCancel,
  onApply,
}: {
  selected: string | null;
  onCancel: () => void;
  onApply: (day: string) => void;
}) {
  const today = useMemo(() => bangkokSessionMonth(new Date()), []);
  const todayDay = useMemo(() => bangkokDay(new Date()), []);
  const initial = selected ? monthFromDay(selected) : today;
  const [visible, setVisible] = useState<SessionMonth>(initial);
  const [pending, setPending] = useState<string | null>(selected);
  const cells = sessionMonthCells(visible);

  return (
    <div className="absolute left-0 top-full z-30 mt-2 w-72 rounded-lg border border-slate-200 bg-white p-3 shadow-lg">
      <div className="mb-2 flex items-center justify-between">
        <button type="button" aria-label="Previous month" onClick={() => setVisible(shiftSessionMonth(visible, -1))} className="rounded p-1 hover:bg-slate-100">
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="text-sm font-medium text-slate-950">{sessionMonthTitle(visible)}</span>
        <button type="button" aria-label="Next month" onClick={() => setVisible(shiftSessionMonth(visible, 1))} className="rounded p-1 hover:bg-slate-100">
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      <div className="grid grid-cols-7 text-center text-[11px] text-slate-400">
        {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((label) => (
          <div key={label} className="py-1">
            {label}
          </div>
        ))}
        {cells.map((day, index) => {
          const ymd = day === null ? null : `${sessionMonthKey(visible)}-${String(day).padStart(2, "0")}`;
          const isToday = day !== null && sessionMonthKey(visible) === sessionMonthKey(today) && day === todayDay;
          return (
            <button
              key={`${sessionMonthKey(visible)}-${index}`}
              type="button"
              disabled={day === null}
              onClick={() => {
                if (ymd) setPending(ymd);
              }}
              className={cn(
                "mx-auto flex h-8 w-8 items-center justify-center rounded-md text-xs",
                day === null && "invisible",
                ymd && ymd === pending && "bg-slate-950 text-white",
                ymd && ymd !== pending && isToday && "ring-1 ring-slate-400",
                ymd && ymd !== pending && "text-slate-700 hover:bg-slate-100",
              )}
            >
              {day ?? ""}
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="rounded-md px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100">
          Cancel
        </button>
        <button
          type="button"
          disabled={pending === null}
          onClick={() => {
            if (pending) onApply(pending);
          }}
          className="rounded-md bg-slate-950 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40"
        >
          Apply
        </button>
      </div>
    </div>
  );
}

function monthFromDay(day: string): SessionMonth {
  return { year: Number(day.slice(0, 4)), month: Number(day.slice(5, 7)) };
}

function filterPrompt(headers: string[]): string {
  const sample = headers.slice(0, 3);
  if (headers.length > 3) return `Filter by ${sample.join(", ")}...`;
  if (sample.length === 0) return "Filter";
  return `Filter by ${sample.join(", ")}`;
}

export function columnDay(iso: string | null): string | null {
  if (!iso) return null;
  return bangkokCalendarDay(iso);
}
