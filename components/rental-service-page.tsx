"use client";

import { useState } from "react";
import { ArrowLeft, MapPin, Navigation } from "lucide-react";
import { rentalServicePath, type RentalServiceDetail } from "@/lib/rentals";
import { SITE_URL } from "@/lib/product-seo";
import type { StoreData } from "@/lib/types";
import { RentalAppBanner } from "./rental-app-banner";
import { ShareButtons } from "./share-buttons";
import { StoreShell } from "./store-shell";
import "./rentals.css";

/** Client half of /rentals/service/[id]. The server half (data, metadata, not-found) is app/rentals/service/[id]/page.tsx. */
export default function RentalServicePage({ store, service }: { store: StoreData; service: RentalServiceDetail }) {
  const [query, setQuery] = useState("");
  return <StoreShell
    store={store}
    nav={{
      onShopAll: () => window.location.assign("/#collection"),
      onFavorites: () => window.location.assign("/?favorites=1#collection"),
      storyHref: "/#our-story",
      isShopAllActive: false,
    }}
    search={{
      query,
      onQueryChange: setQuery,
      onSubmit: () => window.location.assign(`/?q=${encodeURIComponent(query.trim())}#collection`),
    }}
  >
    {() => <main id="main-content" className="section-shell rn-page">
      <RentalServiceDetail service={service} />
      <p className="rn-back"><a href="/rentals">كل المرافق <ArrowLeft size={17} /></a></p>
    </main>}
  </StoreShell>;
}

function RentalServiceDetail({ service }: { service: RentalServiceDetail }) {
  const shareUrl = `${SITE_URL}${rentalServicePath(service.id)}`;
  // Gallery = cover first, then the extra images; the same URL never shows twice.
  const gallery = [...(service.cover ? [service.cover] : []), ...service.images]
    .filter((image, index, all) => all.findIndex((other) => other.url === image.url) === index);
  const [activeImage, setActiveImage] = useState(0);
  const hero = gallery[activeImage] ?? null;
  const branch = service.branch;
  const mapsUrl = branch.latitude != null && branch.longitude != null
    ? `https://www.google.com/maps?q=${branch.latitude},${branch.longitude}`
    : null;

  return <article className="rn-detail">
    <RentalAppBanner serviceId={service.id} />
    <nav className="rn-breadcrumb" aria-label="مسار التنقل"><a href="/rentals">تأجير المرافق</a><span aria-hidden="true">/</span><span aria-current="page">{service.name_ar}</span></nav>
    {hero && <img className="rn-hero" src={hero.url} alt={service.name_ar} />}
    {gallery.length > 1 && <div className="rn-thumbs" role="group" aria-label="صور الخدمة">
      {gallery.map((image, index) => (
        <button key={image.url} type="button" className="rn-thumb" aria-current={index === activeImage} aria-label={`الصورة ${index + 1}`} onClick={() => setActiveImage(index)}>
          <img src={image.url} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        </button>
      ))}
    </div>}
    <h1>{service.name_ar}</h1>
    {service.categories.length > 0 && <div className="rn-chips" aria-label="التصنيفات">
      {service.categories.map((category) => <a key={category.id} className="rn-chip" href={`/rentals/category/${category.id}`}>{category.name_ar}</a>)}
    </div>}
    {service.description_ar && <p className="rn-description">{service.description_ar}</p>}

    <section className="rn-branch" aria-label="الموقع">
      <h2>الموقع</h2>
      <p><MapPin /> {branch.name_ar}</p>
      {branch.address_ar && <p>{branch.address_ar}</p>}
      {mapsUrl && <a className="rn-map-link" href={mapsUrl} target="_blank" rel="noopener noreferrer"><Navigation size={15} /> عرض الموقع على الخريطة</a>}
    </section>

    <section className="rn-book" aria-label="الحجز">
      <span className="rn-badge">{service.mode === "QUOTE" ? "عبر عرض سعر" : "حجز مباشر"}</span>
      {service.mode === "QUOTE"
        ? <a className="button button-primary" href={`/rentals/quote/${service.id}`}>اطلب عرض سعر</a>
        : <a className="button button-primary" href={`/rentals/book/${service.id}`}>احجز</a>}
    </section>

    <section className="rn-share" aria-label="مشاركة الخدمة">
      <h2>شارك الخدمة</h2>
      <ShareButtons url={shareUrl} title={service.name_ar} />
    </section>
  </article>;
}
