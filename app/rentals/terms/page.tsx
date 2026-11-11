import type { Metadata } from "next";
import { SitePage } from "@/components/site-page";
import { readStore } from "@/lib/catalog";
import { fetchRentalTerms } from "@/lib/rental-data";
import { STORE_NAME } from "@/lib/product-seo";

export const revalidate = 60;
const CACHE = { revalidate };

export const metadata: Metadata = {
  title: `شروط وأحكام تأجير المرافق | ${STORE_NAME}`,
  description: "الشروط والأحكام الحالية لحجز مرافق نادي الأنصار وتأجيرها عبر المتجر الإلكتروني.",
  alternates: { canonical: "/rentals/terms" },
};

export default async function Page() {
  const store = await readStore(CACHE);
  const terms = await fetchRentalTerms().catch(() => null);
  return <SitePage store={store}>
    <main id="main-content" className="section-shell rn-page rn-detail">
      <span className="section-kicker">تأجير المرافق</span>
      <h1>الشروط والأحكام<span className="heading-dot">.</span></h1>
      {terms
        ? <>
            <p className="rn-terms-version">الإصدار {terms.version}</p>
            <div className="rn-terms-body rn-description">{terms.content_ar}</div>
          </>
        : <p className="rn-note">لا توجد شروط وأحكام منشورة حاليًا. سيتم نشرها قبل فتح الحجز.</p>}
    </main>
  </SitePage>;
}
