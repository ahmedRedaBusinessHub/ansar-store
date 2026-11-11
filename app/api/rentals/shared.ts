import { NextResponse } from "next/server";
import { z } from "zod";
import { uuid } from "@/app/api/checkout/shared";
import { createWindowLimiter } from "@/lib/rate-window";
import { clearSessionCookie } from "@/lib/session";
import { UpstreamError } from "@/lib/upstream";

/** Per-IP rental booking attempts in this process (web-api also limits per user). */
export const rentalBookingIpLimiter = createWindowLimiter(20, 10 * 60 * 1000);

export function fail(status: number, error: string, extra: Record<string, unknown> = {}): NextResponse {
  return NextResponse.json({ error, ...extra }, { status });
}

/**
 * Browser contract: { error, code? }.
 * 401 clears cookie; 429 -> rate_limited; 403/404 -> not_found + code;
 * other 4xx -> 409|422 booking_rejected + code; else 503 upstream_unavailable.
 */
export function rentalFailure(error: unknown): NextResponse {
  if (error instanceof UpstreamError) {
    if (error.status === 401) {
      const response = fail(401, "unauthenticated");
      clearSessionCookie(response);
      return response;
    }
    if (error.status === 429) {
      return fail(429, "rate_limited", { code: "RATE_LIMIT_EXCEEDED" });
    }
    if (error.status === 404 || error.status === 403) {
      return fail(404, "not_found", { code: error.code });
    }
    if (error.status >= 400 && error.status < 500) {
      return fail(error.status === 409 ? 409 : 422, "booking_rejected", {
        code: error.code,
      });
    }
  }
  return fail(503, "upstream_unavailable");
}

export const previewBookingSchema = z.object({
  serviceId: uuid,
  slotIds: z.array(uuid).min(1).max(50),
  addons: z
    .array(
      z.object({
        addonId: uuid,
        quantity: z.number().int().min(0).max(999),
      }),
    )
    .nullish()
    .transform((val) => val ?? []),
  answers: z
    .record(z.string(), z.unknown())
    .nullish()
    .transform((val) => val ?? {}),
  couponCode: z
    .string()
    .trim()
    .max(40)
    .nullish()
    .transform((val) => (val && val.length > 0 ? val : undefined)),
  pointsToSpend: z.number().int().min(0).optional(),
});

export const createBookingSchema = previewBookingSchema.extend({
  termsId: uuid,
  acceptTerms: z.literal(true),
});
