import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isJsonRequest } from "@/lib/session";
import { upstream } from "@/lib/upstream";
import { fail, readBody, tokenOrNull, upstreamFailure, uuid } from "../../../checkout/shared";

export const runtime = "nodejs";
// Moyasar ids are UUID-like; anything else is refused before reaching web-api.
const schema = z.object({ providerPaymentId: z.string().regex(/^[A-Za-z0-9_-]{1,255}$/) });

/**
 * Called by the Moyasar form's on_completed hook, right after Moyasar creates
 * the charge and before 3-D Secure. The web form cannot send our given_id, so
 * this is what lets the webhook match the charge to our payment. web-api
 * verifies the id against Moyasar before storing it.
 */
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isJsonRequest(request)) return fail(415, "invalid_input");
  const token = tokenOrNull(request);
  if (!token) return fail(401, "unauthenticated");
  const { id } = await context.params;
  const parsed = schema.safeParse(await readBody(request));
  if (!uuid.safeParse(id).success || !parsed.success) return fail(400, "invalid_input");
  try {
    await upstream<unknown>(`/api/v2/payments/${id}/provider-ref`, {
      method: "POST",
      token,
      body: { provider_payment_id: parsed.data.providerPaymentId },
    });
    return NextResponse.json({ paymentId: id, bound: true });
  } catch (error) {
    return upstreamFailure(error);
  }
}
