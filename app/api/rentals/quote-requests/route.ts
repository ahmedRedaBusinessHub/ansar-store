import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { readBody, uuid } from "@/app/api/checkout/shared";
import { clientIpFrom } from "@/lib/client-ip";
import { getSessionToken, isJsonRequest } from "@/lib/session";
import { upstream } from "@/lib/upstream";
import { fail, rentalFailure } from "@/app/api/rentals/shared";

export const runtime = "nodejs";

const quoteSchema = z.object({
  serviceId: uuid,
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
  termsId: uuid,
  acceptTerms: z.literal(true),
});

export async function POST(request: NextRequest) {
  if (!isJsonRequest(request)) return fail(415, "invalid_input");

  const token = getSessionToken(request);
  if (!token) return fail(401, "unauthenticated");

  const parsed = quoteSchema.safeParse(await readBody(request));
  if (!parsed.success) return fail(400, "invalid_input");

  try {
    const { data } = await upstream<{ quote_request: { id: string; status: string } }>(
      "/api/v2/rentals/quote-requests",
      {
        method: "POST",
        token,
        clientIp: clientIpFrom(request.headers),
        body: {
          service_id: parsed.data.serviceId,
          addons: parsed.data.addons.map((a) => ({
            addon_id: a.addonId,
            quantity: a.quantity,
          })),
          answers: parsed.data.answers,
          terms_id: parsed.data.termsId,
          accept_terms: true,
        },
      },
    );
    return NextResponse.json(data.quote_request, { status: 201 });
  } catch (error) {
    return rentalFailure(error);
  }
}
