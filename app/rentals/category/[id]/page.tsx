import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RentalCard } from "@/components/rental-card";
import { SitePage } from "@/components/site-page";
import { readStore } from "@/lib/catalog";
import { fetchRentalCategories, fetchRentalServices } from "@/lib/rental-data";
import { isUuid, type RentalCategory, type RentalServiceListItem } from "@/lib/rentals";
import { STORE_NAME } from "@/lib/product-seo";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

async function loadCategory(id: string): Promise<RentalCategory | null> {
  if (!isUuid(id)) return null;
  const categories = await fetchRentalCategories().catch(() => []);
  return categories.find((category) => category.id === id) ?? null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const category = await loadCategory(id);
  if (!category) return { title: `التصنيف غير متاح | تأجير المرافق | ${STORE_NAME}`, robots: { index: false, follow: false } };
  const title = `${category.name_ar} | تأجير المرافق | ${STORE_NAME}`;
  return {
    title,
    description: `تصفّح مرافق ${category.name_ar} المتاحة للحجز في فروع نادي الأنصار، واحجز موعدك أو اطلب عرض سعر.`,
    alternates: { canonical: `/rentals/category/${id}` },
    openGraph: {
      type: "website", url: `/rentals/category/${id}`, siteName: STORE_NAME, locale: "ar_SA", title,
      ...(category.image_url ? { images: [{ url: category.image_url, alt: category.name_ar }] } : {}),
    },
    twitter: { card: category.image_url ? "summary_large_image" : "summary", title },
  };
}

export default async function Page({ params, searchParams }: Props) {
  const { id } = await params;
  const category = await loadCategory(id);
  if (!category) notFound();
  const [store, services] = await Promise.all([
    readStore({ revalidate: 60 }),
    fetchRentalServices({ categoryId: id }).catch(() => [] as RentalServiceListItem[]),
  ]);
  // Branch filter comes from the services' own branches; an unknown ?branch= means "all branches".
  const branches = [...new Map(services.map((service) => [service.branch.id, service.branch])).values()];
  const { branch } = await searchParams;
  const branchId = typeof branch === "string" ? branch : "";
  const activeBranch = branches.find((candidate) => candidate.id === branchId) ?? null;
  const visible = activeBranch ? services.filter((service) => service.branch.id === activeBranch.id) : services;
  const categoryHref = `/rentals/category/${id}`;
  return <SitePage store={store}>
    <main id="main-content" className="section-shell rn-page">
      <nav className="rn-breadcrumb" aria-label="مسار التنقل"><a href="/rentals">تأجير المرافق</a><span aria-hidden="true">/</span><span aria-current="page">{category.name_ar}</span></nav>
      <h1>{category.name_ar}<span className="heading-dot">.</span></h1>
      {branches.length > 1 && <nav className="rn-filter" aria-label="تصفية حسب الفرع">
        <a className={`rn-chip${activeBranch ? "" : " rn-chip-active"}`} href={categoryHref}>كل الفروع</a>
        {branches.map((candidate) => (
          <a key={candidate.id} className={`rn-chip${activeBranch?.id === candidate.id ? " rn-chip-active" : ""}`} href={`${categoryHref}?branch=${candidate.id}`}>{candidate.name_ar}</a>
        ))}
      </nav>}
      {visible.length === 0
        ? <div className="rn-empty"><h2>لا توجد مرافق في هذا التصنيف حاليًا</h2><p>تصفّح التصنيفات الأخرى من صفحة تأجير المرافق.</p><a className="button button-primary" href="/rentals">كل المرافق</a></div>
        : <div className="rn-grid">{visible.map((service) => <RentalCard key={service.id} service={service} />)}</div>}
    </main>
  </SitePage>;
}
