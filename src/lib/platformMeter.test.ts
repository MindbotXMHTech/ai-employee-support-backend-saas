import { describe, expect, it } from "vitest";
import { platformMeterFromPath, switchPlatformMeter } from "./platformMeter";

describe("platformMeterFromPath", () => {
  it("treats the session routes as the session meter", () => {
    expect(platformMeterFromPath("/platform/sessions")).toBe("sessions");
    expect(platformMeterFromPath("/platform/sessions/tenants")).toBe("sessions");
    expect(platformMeterFromPath("/platform/sessions/usage")).toBe("sessions");
    expect(platformMeterFromPath("/platform/sessions/audit-logs")).toBe("sessions");
  });

  it("treats the message platform routes as the message meter", () => {
    expect(platformMeterFromPath("/platform")).toBe("messages");
    expect(platformMeterFromPath("/platform/tenants")).toBe("messages");
    expect(platformMeterFromPath("/platform/usage")).toBe("messages");
    expect(platformMeterFromPath("/platform/audit-logs")).toBe("messages");
    expect(platformMeterFromPath("/platform/model-pricing")).toBe("messages");
  });
});

describe("switchPlatformMeter", () => {
  it("keeps the current path when the meter is already selected", () => {
    expect(switchPlatformMeter("/platform/usage", "messages")).toBe("/platform/usage");
    expect(switchPlatformMeter("/platform/sessions/usage", "sessions")).toBe("/platform/sessions/usage");
  });

  it("opens the same screen in the session meter", () => {
    expect(switchPlatformMeter("/platform", "sessions")).toBe("/platform/sessions");
    expect(switchPlatformMeter("/platform/tenants", "sessions")).toBe("/platform/sessions/tenants");
    expect(switchPlatformMeter("/platform/tenants/11111111-1111-4111-8111-111111111111", "sessions")).toBe(
      "/platform/sessions/tenants",
    );
    expect(switchPlatformMeter("/platform/usage", "sessions")).toBe("/platform/sessions/usage");
    expect(switchPlatformMeter("/platform/audit-logs", "sessions")).toBe("/platform/sessions/audit-logs");
  });

  it("returns to the session overview from a screen that has no session twin", () => {
    expect(switchPlatformMeter("/platform/model-pricing", "sessions")).toBe("/platform/sessions");
  });

  it("opens the same screen in the message meter", () => {
    expect(switchPlatformMeter("/platform/sessions", "messages")).toBe("/platform");
    expect(switchPlatformMeter("/platform/sessions/tenants", "messages")).toBe("/platform/tenants");
    expect(switchPlatformMeter("/platform/sessions/usage", "messages")).toBe("/platform/usage");
    expect(switchPlatformMeter("/platform/sessions/audit-logs", "messages")).toBe("/platform/audit-logs");
  });
});
