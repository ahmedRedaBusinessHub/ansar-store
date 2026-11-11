import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { MemberRentalListItem } from "@/lib/rentals";
import { getSessionToken } from "@/lib/session";
import { upstream } from "@/lib/upstream";
import { fail, rentalFailure } from "@/app/api/rentals/shared";

export const runtime = "nodejs";

const ME_PER_PAGE = 20;

const pageSchema = z.coerce
  .number()
  .int()
  .min(1)
  .max(1000)
  .default(1);

/** The member's merged rentals (bookings + quote requests, newest first). */
export async function GET(request: NextRequest) {
  const token = getSessionToken(request);
  if (!token) return fail(401, "unauthenticated");

  const parsed = pageSchema.safeParse(request.nextUrl.searchParams.get("page") ?? undefined);
  if (!parsed.success) return fail(400, "invalid_input");
  const page = parsed.data;

  try {
    const { data, meta } = await upstream<MemberRentalListItem[]>(
      `/api/v2/rentals/me?page=${page}&perPage=${ME_PER_PAGE}`,
      { token },
    );
    const pages = typeof (meta as { pagesCount?: unknown } | null)?.pagesCount === "number"
      ? (meta as { pagesCount: number }).pagesCount
      : 0;
    return NextResponse.json({ items: Array.isArray(data) ? data : [], page, hasMore: page < pages });
  } catch (error) {
    return rentalFailure(error);
  }
}
