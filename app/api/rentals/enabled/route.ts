import { NextResponse } from "next/server";
import { fetchRentalsEnabled } from "@/lib/rental-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The nav reads this so "تأجير المرافق" appears only while `rentals_enabled` is on (cached 60s upstream). */
export async function GET() {
  return NextResponse.json({ enabled: await fetchRentalsEnabled() });
}
