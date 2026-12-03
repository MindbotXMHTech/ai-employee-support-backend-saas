export type PlatformMeter = "messages" | "sessions";

export function platformMeterFromPath(pathname: string): PlatformMeter {
  return pathname === "/platform/sessions" || pathname.startsWith("/platform/sessions/")
    ? "sessions"
    : "messages";
}

/** Same screen in the other meter. Screens that exist on only one meter land on that meter's overview. */
export function switchPlatformMeter(pathname: string, meter: PlatformMeter): string {
  if (platformMeterFromPath(pathname) === meter) return pathname;

  if (meter === "sessions") {
    if (pathname.startsWith("/platform/tenants")) return "/platform/sessions/tenants";
    if (pathname.startsWith("/platform/usage")) return "/platform/sessions/usage";
    if (pathname.startsWith("/platform/audit-logs")) return "/platform/sessions/audit-logs";
    return "/platform/sessions";
  }

  if (pathname.startsWith("/platform/sessions/tenants")) return "/platform/tenants";
  if (pathname.startsWith("/platform/sessions/usage")) return "/platform/usage";
  if (pathname.startsWith("/platform/sessions/audit-logs")) return "/platform/audit-logs";
  return "/platform";
}
