import { NextRequest, NextResponse } from "next/server";
import { uuid } from "@/app/api/checkout/shared";
import { getSessionToken } from "@/lib/session";
import { upstream } from "@/lib/upstream";
import { fail, rentalFailure } from "@/app/api/rentals/shared";

export const runtime = "nodejs";

/** The owner's quote-request detail — the upstream `data` passes through unchanged (snake_case). */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const token = getSessionToken(request);
  if (!token) return fail(401, "unauthenticated");

  const { id } = await context.params;
  if (!uuid.safeParse(id).success) return fail(400, "invalid_input");

  try {
    const { data } = await upstream<unknown>(`/api/v2/rentals/quote-requests/${id}`, { token });
    return NextResponse.json(data);
  } catch (error) {
    return rentalFailure(error);
  }
}
