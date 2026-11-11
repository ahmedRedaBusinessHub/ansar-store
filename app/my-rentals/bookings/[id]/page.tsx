import type { Metadata } from "next";
import { notFound } from "next/navigation";
import BookingDetailClient from "./booking-detail-client";
import { readStore } from "@/lib/catalog";
import { isUuid } from "@/lib/rentals";
import { STORE_NAME } from "@/lib/product-seo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: `تفاصيل حجز المرفق | ${STORE_NAME}`,
  robots: { index: false, follow: false },
};

type Props = { params: Promise<{ id: string }> };

export default async function Page({ params }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  return <BookingDetailClient store={await readStore()} id={id} />;
}
