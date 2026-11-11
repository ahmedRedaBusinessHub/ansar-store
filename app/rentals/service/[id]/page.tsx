import type { Metadata } from "next";
import { notFound } from "next/navigation";
import RentalServicePage from "@/components/rental-service-page";
import { readStore } from "@/lib/catalog";
import { fetchRentalService } from "@/lib/rental-data";
import { isUuid, rentalServicePath } from "@/lib/rentals";
import { IOS_APP_ID, SITE_URL, STORE_NAME } from "@/lib/product-seo";

// ISR for the static part (title, description, cover). The booking CTA is a plain link, so no fresh data is needed.
export const revalidate = 60;
export const dynamicParams = true;
export async function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const service = isUuid(id) ? await fetchRentalService(id).catch(() => null) : null;
  if (!service) return { title: `الخدمة غير متاحة | تأجير المرافق | ${STORE_NAME}`, robots: { index: false, follow: false } };
  const description = service.description_ar.slice(0, 160) || service.name_ar;
  const url = `${SITE_URL}${rentalServicePath(service.id)}`;
  return {
    title: `${service.name_ar} | تأجير المرافق | ${STORE_NAME}`,
    description,
    alternates: { canonical: rentalServicePath(service.id) },
    openGraph: {
      type: "website", url, siteName: STORE_NAME, locale: "ar_SA", title: service.name_ar, description,
      ...(service.cover ? { images: [{ url: service.cover.url, alt: service.name_ar }] } : {}),
    },
    twitter: { card: service.cover ? "summary_large_image" : "summary", title: service.name_ar, description },
    // Safari Smart App Banner: opens this service in the app, or the App Store.
    itunes: { appId: IOS_APP_ID, appArgument: url },
  };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [store, service] = await Promise.all([readStore({ revalidate: 60 }), fetchRentalService(id)]);
  if (!service) notFound();
  return <RentalServicePage store={store} service={service} />;
}
