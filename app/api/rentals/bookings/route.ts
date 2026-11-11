import { NextResponse, type NextRequest } from "next/server";
import { readBody } from "@/app/api/checkout/shared";
import { clientIpFrom } from "@/lib/client-ip";
import type { RentalBookingCreated } from "@/lib/rentals";
import { getSessionToken, isJsonRequest } from "@/lib/session";
import { upstream } from "@/lib/upstream";
import {
  createBookingSchema,
  fail,
  rentalBookingIpLimiter,
  rentalFailure,
} from "@/app/api/rentals/shared";

export const runtime = "nodejs";

interface UpstreamBookingResponse {
  booking: {
    id: string;
    status: string;
    total: string;
    hold_expires_at?: string | null;
  };
  requires_payment: boolean;
}

export async function POST(request: NextRequest) {
  if (!isJsonRequest(request)) return fail(415, "invalid_input");

  const token = getSessionToken(request);
  if (!token) return fail(401, "unauthenticated");

  const clientIp = clientIpFrom(request.headers);
  if (clientIp && rentalBookingIpLimiter.hit(clientIp)) {
    return fail(429, "rate_limited");
  }

  const body = await readBody(request);
  const parsed = createBookingSchema.safeParse(body);
  if (!parsed.success) return fail(400, "invalid_input");

  const upstreamBody = {
    service_id: parsed.data.serviceId,
    slot_ids: parsed.data.slotIds,
    addons: parsed.data.addons.map((a) => ({
      addon_id: a.addonId,
      quantity: a.quantity,
    })),
    answers: parsed.data.answers,
    ...(parsed.data.couponCode ? { coupon_code: parsed.data.couponCode } : {}),
    ...(parsed.data.pointsToSpend !== undefined
      ? { points_to_spend: parsed.data.pointsToSpend }
      : {}),
    terms_id: parsed.data.termsId,
    accept_terms: true,
  };

  try {
    const { data } = await upstream<UpstreamBookingResponse>(
      "/api/v2/rentals/bookings",
      {
        method: "POST",
        token,
        clientIp,
        body: upstreamBody,
      },
    );

    const created: RentalBookingCreated = {
      id: data.booking.id,
      status: data.booking.status,
      total: data.booking.total,
      holdExpiresAt: data.booking.hold_expires_at ?? null,
      requiresPayment: data.requires_payment,
    };

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return rentalFailure(error);
  }
}
