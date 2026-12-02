import { NextRequest, NextResponse } from "next/server";
import { checkPartnerProvisionRateLimit, readPartnerRateLimitAddress } from "@/lib/api/partnerRateLimit";

function callerAddress(request: NextRequest): string | null {
  return readPartnerRateLimitAddress(request.headers);
}

function rateLimited(message: string, retryAfterSec: number) {
  return NextResponse.json(
    { error: { code: "RATE_LIMITED", message } },
    { status: 429, headers: { "Retry-After": String(retryAfterSec) } },
  );
}

export function takePartnerAddressBudget(request: NextRequest, message: string): NextResponse | null {
  const result = checkPartnerProvisionRateLimit({
    ip: callerAddress(request),
    scope: "address",
  });
  if (result.ok) return null;
  return rateLimited(message, result.retryAfterSec);
}

export function takePartnerCompanyCodeBudget(
  request: NextRequest,
  companyCode: string,
  message: string,
): NextResponse | null {
  const result = checkPartnerProvisionRateLimit({
    ip: callerAddress(request),
    companyCode,
    scope: "company",
  });
  if (result.ok) return null;
  return rateLimited(message, result.retryAfterSec);
}
