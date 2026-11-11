import type { Metadata } from "next";
import { notFound } from "next/navigation";
import QuoteClient from "./quote-client";
import { readStore } from "@/lib/catalog";
import { fetchRentalService, fetchRentalTerms } from "@/lib/rental-data";
import { isUuid } from "@/lib/rentals";
import { STORE_NAME } from "@/lib/product-seo";

export const revalidate = 60;
export const dynamicParams = true;
export async function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ serviceId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return {
    title: `طلب عرض سعر | تأجير المرافق | ${STORE_NAME}`,
    robots: { index: false, follow: false },
  };
}

export default async function Page({ params }: Props) {
  const { serviceId } = await params;
  if (!isUuid(serviceId)) notFound();
  const [store, service, terms] = await Promise.all([
    readStore({ revalidate: 60 }),
    fetchRentalService(serviceId),
    fetchRentalTerms(),
  ]);
  // Quote requests exist only for QUOTE-mode services; anything else is a 404, never an error page.
  if (!service || service.mode !== "QUOTE") notFound();
  return <QuoteClient store={store} service={service} terms={terms} />;
}
