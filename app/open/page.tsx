import type { Metadata } from "next";
import OpenClient from "./open-client";
import { STORE_NAME } from "@/lib/product-seo";
import { fetchRentalService } from "@/lib/rental-data";
import { openRedirectTarget } from "@/lib/rentals";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const SERVICE_PREFIX = "/rentals/service/";
const DESCRIPTION_MAX = 160;

/** Next collapses repeated query keys into arrays — rebuild a URLSearchParams so every `to` stays visible. */
function toUrlSearchParams(params: Record<string, string | string[] | undefined>): URLSearchParams {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (Array.isArray(value)) for (const item of value) search.append(key, item);
    else if (typeof value === "string") search.append(key, value);
  }
  return search;
}

async function targetService(target: string | null) {
  if (!target?.startsWith(SERVICE_PREFIX)) return null; // category targets have no service preview
  try {
    return await fetchRentalService(target.slice(SERVICE_PREFIX.length));
  } catch {
    return null; // web-api down: the handoff still works, only the preview falls back
  }
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const service = await targetService(openRedirectTarget(toUrlSearchParams(await searchParams)));
  if (!service) {
    // Plain /open stays a private handoff page (root layout: /open sets noindex itself).
    return { robots: { index: false, follow: false } };
  }
  const description = service.description_ar.slice(0, DESCRIPTION_MAX);
  const path = `${SERVICE_PREFIX}${service.id}`;
  return {
    title: `${service.name_ar} | تأجير المرافق | ${STORE_NAME}`,
    description,
    // The layout noindexes /open, but link previews (WhatsApp) require a crawlable page —
    // re-allow crawling here; the canonical keeps the service page as the indexed URL.
    robots: { index: true, follow: true },
    // The service page is the real destination — let crawlers consolidate `/open` onto it.
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      url: path,
      siteName: STORE_NAME,
      locale: "ar_SA",
      title: service.name_ar,
      description,
      ...(service.cover ? { images: [{ url: service.cover.url }] } : {}),
    },
    twitter: { card: service.cover ? "summary_large_image" : "summary", title: service.name_ar, description },
  };
}

export default async function Page({ searchParams }: Props) {
  const target = openRedirectTarget(toUrlSearchParams(await searchParams));
  return <OpenClient target={target} />;
}
