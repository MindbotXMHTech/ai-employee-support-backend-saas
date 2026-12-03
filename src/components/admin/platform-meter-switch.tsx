"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check, ChevronDown } from "lucide-react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { DialogClose } from "@/components/ui/dialog";
import { platformMeterFromPath, switchPlatformMeter, type PlatformMeter } from "@/lib/platformMeter";
import { cn } from "@/lib/utils";

const meters: Array<{ id: PlatformMeter; label: string; detail: string }> = [
  { id: "messages", label: "Messages", detail: "Monthly message limit" },
  { id: "sessions", label: "AI Sessions", detail: "Session balances and events" },
];

export function PlatformMeterSwitch({ closeOnNavigate = false }: { closeOnNavigate?: boolean }) {
  const pathname = usePathname();
  const current = platformMeterFromPath(pathname);
  const currentMeter = meters.find((meter) => meter.id === current) ?? meters[0];

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className="flex w-full items-center justify-between rounded-md border border-slate-200 bg-white px-3 py-2 text-left hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-950">
        <span>
          <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">Platform Admin</span>
          <span className="block text-sm font-medium text-slate-950">{currentMeter.label}</span>
        </span>
        <ChevronDown className="h-4 w-4 text-slate-500" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Content
        align="start"
        sideOffset={6}
        className="z-[70] w-[var(--radix-dropdown-menu-trigger-width)] rounded-md border border-slate-200 bg-white p-1 shadow-lg"
      >
        {meters.map((meter) => {
          const href = switchPlatformMeter(pathname, meter.id);
          const selected = meter.id === current;
          const item = (
            <Link href={href} className="flex items-start gap-2 rounded-sm px-2 py-2 outline-none data-[highlighted]:bg-slate-100">
              <Check className={cn("mt-0.5 h-4 w-4", selected ? "text-slate-950" : "text-transparent")} />
              <span>
                <span className="block text-sm font-medium text-slate-950">{meter.label}</span>
                <span className="block text-xs text-slate-500">{meter.detail}</span>
              </span>
            </Link>
          );
          return (
            <DropdownMenu.Item key={meter.id} asChild>
              {closeOnNavigate ? <DialogClose asChild>{item}</DialogClose> : item}
            </DropdownMenu.Item>
          );
        })}
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  );
}
