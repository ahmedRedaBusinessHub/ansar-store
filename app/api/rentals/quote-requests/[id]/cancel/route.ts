import { NextRequest, NextResponse } from "next/server";
import { uuid } from "@/app/api/checkout/shared";
import { clientIpFrom } from "@/lib/client-ip";
import { getSessionToken, isJsonRequest } from "@/lib/session";
import { upstream } from "@/lib/upstream";
import { fail, rentalFailure } from "@/app/api/rentals/shared";

export const runtime = "nodejs";

/** Cancels the owner's quote request; any non-cancellable state comes back 409 with the upstream code. */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  if (!isJsonRequest(request)) return fail(415, "invalid_input");

  const token = getSessionToken(request);
  if (!token) return fail(401, "unauthenticated");

  const { id } = await context.params;
  if (!uuid.safeParse(id).success) return fail(400, "invalid_input");

  try {
    const { data } = await upstream<unknown>(`/api/v2/rentals/quote-requests/${id}/cancel`, {
      method: "POST",
      token,
      clientIp: clientIpFrom(request.headers),
      body: {},
    });
    return NextResponse.json(data);
  } catch (error) {
    return rentalFailure(error);
  }
}
