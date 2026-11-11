import type { Metadata } from "next";
import { SitePage } from "@/components/site-page";
import { readStore } from "@/lib/catalog";
import { fetchRentalCategories } from "@/lib/rental-data";
import { STORE_NAME } from "@/lib/product-seo";

export const revalidate = 60;
const CACHE = { revalidate };

export const metadata: Metadata = {
  title: `تأجير المرافق | ${STORE_NAME}`,
  description: "تصفّح مرافق نادي الأنصار المتاحة للحجز: ملاعب وقاعات ومرافق رياضية، واحجز موعدك أو اطلب عرض سعر.",
  alternates: { canonical: "/rentals" },
};

export default async function Page() {
  const store = await readStore(CACHE);
  let categories: Awaited<ReturnType<typeof fetchRentalCategories>> = [];
  try {
    categories = await fetchRentalCategories();
  } catch {
    categories = []; // a failed fetch drops only the grid (the flag gate hides the page when rentals are off)
  }
  return <SitePage store={store}>
    <main id="main-content" className="section-shell rn-page">
      <span className="section-kicker">مرافق الأنصار</span>
      <h1>تأجير المرافق<span className="heading-dot">.</span></h1>
      <p className="rn-intro">اختر التصنيف المناسب، تصفّح المرافق المتاحة في كل فرع، واحجز موعدك أو اطلب عرض سعر.</p>
      {categories.length === 0
        ? <div className="rn-empty"><h2>لا توجد مرافق متاحة الآن</h2><p>سيتم إضافة المرافق قريبًا.</p><a className="button button-primary" href="/">تصفّح المتجر</a></div>
        : <div className="rn-grid">
            {categories.map((category) => (
              <a key={category.id} className="rn-card" href={`/rentals/category/${category.id}`}>
                {category.image_url
                  ? <img src={category.image_url} alt="" loading="lazy" />
                  : <span className="rn-card-fallback" aria-hidden="true" />}
                <div className="rn-card-body"><h2>{category.name_ar}</h2></div>
              </a>
            ))}
          </div>}
    </main>
  </SitePage>;
}
