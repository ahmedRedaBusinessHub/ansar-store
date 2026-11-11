import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { readBody, uuid } from "@/app/api/checkout/shared";
import { clientIpFrom } from "@/lib/client-ip";
import { getSessionToken, isJsonRequest } from "@/lib/session";
import { upstream } from "@/lib/upstream";
import { fail, rentalFailure } from "@/app/api/rentals/shared";

export const runtime = "nodejs";

const reasonSchema = z.object({
  reason: z.string().trim().min(1).max(500),
});

/** Files a cancellation request for the booking through the shared v2 endpoint. */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  if (!isJsonRequest(request)) return fail(415, "invalid_input");

  const token = getSessionToken(request);
  if (!token) return fail(401, "unauthenticated");

  const { id } = await context.params;
  if (!uuid.safeParse(id).success) return fail(400, "invalid_input");

  const parsed = reasonSchema.safeParse(await readBody(request));
  if (!parsed.success) return fail(400, "invalid_input");

  try {
    const { data } = await upstream<unknown>("/api/v2/cancellation-requests", {
      method: "POST",
      token,
      clientIp: clientIpFrom(request.headers),
      body: {
        purchase_type: "RENTAL_BOOKING",
        purchase_id: id,
        reason: parsed.data.reason,
      },
    });
    return NextResponse.json(data, { status: 201 });
  } catch (error) {
    return rentalFailure(error);
  }
}
