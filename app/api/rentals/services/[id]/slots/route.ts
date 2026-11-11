import { NextResponse, type NextRequest } from "next/server";
import { uuid } from "@/app/api/checkout/shared";
import { clientIpFrom } from "@/lib/client-ip";
import type { RentalSlotDay } from "@/lib/rentals";
import { upstream } from "@/lib/upstream";
import { fail, rentalFailure } from "@/app/api/rentals/shared";

export const runtime = "nodejs";

const VALID_DAYS = new Set(["1", "3", "5", "7"]);
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isValidDate(dateStr: string): boolean {
  if (!DATE_REGEX.test(dateStr)) return false;
  const time = Date.parse(dateStr);
  return !Number.isNaN(time);
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!uuid.safeParse(id).success) {
    return fail(400, "invalid_input");
  }

  const { searchParams } = new URL(request.url);
  const days = searchParams.get("days") ?? "";
  if (!VALID_DAYS.has(days)) {
    return fail(400, "invalid_input");
  }

  const from = searchParams.get("from");
  if (from !== null && !isValidDate(from)) {
    return fail(400, "invalid_input");
  }

  const query = new URLSearchParams({ days });
  if (from) {
    query.set("from", from);
  }

  const clientIp = clientIpFrom(request.headers);

  try {
    const { data } = await upstream<RentalSlotDay[] | { days: RentalSlotDay[] }>(
      `/api/v2/rentals/services/${id}/slots?${query.toString()}`,
      { clientIp },
    );

    const daysList = Array.isArray(data)
      ? data
      : (data as { days?: RentalSlotDay[] })?.days ?? [];

    return NextResponse.json({ days: daysList });
  } catch (error) {
    return rentalFailure(error);
  }
}
