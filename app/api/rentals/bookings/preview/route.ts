import { NextResponse, type NextRequest } from "next/server";
import { readBody } from "@/app/api/checkout/shared";
import { clientIpFrom } from "@/lib/client-ip";
import type { RentalPricePreview } from "@/lib/rentals";
import { getSessionToken, isJsonRequest } from "@/lib/session";
import { upstream } from "@/lib/upstream";
import { fail, previewBookingSchema, rentalFailure } from "@/app/api/rentals/shared";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (!isJsonRequest(request)) return fail(415, "invalid_input");

  const token = getSessionToken(request);
  if (!token) return fail(401, "unauthenticated");

  const body = await readBody(request);
  const parsed = previewBookingSchema.safeParse(body);
  if (!parsed.success) return fail(400, "invalid_input");

  const clientIp = clientIpFrom(request.headers);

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
  };

  try {
    const { data } = await upstream<RentalPricePreview>(
      "/api/v2/rentals/bookings/preview",
      {
        method: "POST",
        token,
        clientIp,
        body: upstreamBody,
      },
    );

    return NextResponse.json(data);
  } catch (error) {
    return rentalFailure(error);
  }
}
