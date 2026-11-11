"use client";

import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { quoteStatusLabel, rentalStatusLabel, type MemberRentalListItem } from "@/lib/rentals";
import type { StoreData } from "@/lib/types";
import { StoreShell, type StoreShellApi } from "@/components/store-shell";
import { bookingStatusTone, dateLabel, money, quoteStatusTone, type StatusTone } from "./account-view";

/** Client half of /my-rentals: the member's bookings + quote requests, newest first. */
export default function MyRentalsClient({ store }: { store: StoreData }) {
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
    {(api) => <main id="main-content" className="section-shell rn-page">
      <h1>حجوزات المرافق<span className="heading-dot">.</span></h1>
      <MyRentals api={api} />
      <p className="rn-back"><a href="/rentals"><ArrowLeft size={17} /> تأجير المرافق</a></p>
    </main>}
  </StoreShell>;
}

function statusLabel(item: MemberRentalListItem): string {
  return item.kind === "BOOKING"
    ? rentalStatusLabel(item.status)
    : quoteStatusLabel(item.status);
}

function statusTone(item: MemberRentalListItem): StatusTone {
  return item.kind === "BOOKING" ? bookingStatusTone(item.status) : quoteStatusTone(item.status);
}

function statusHref(item: MemberRentalListItem): string {
  return item.kind === "BOOKING" ? `/my-rentals/bookings/${item.id}` : `/my-rentals/quotes/${item.id}`;
}

function MyRentals({ api }: { api: StoreShellApi }) {
  const [items, setItems] = useState<MemberRentalListItem[] | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [failed, setFailed] = useState(false);
  const [prompted, setPrompted] = useState(false);
  const userId = api.session.user?.id ?? null;
  const ready = api.session.ready;
  const openAuth = api.openAuth;
  const setUser = api.session.setUser;

  // Signed-in only: open the auth dialog once when signed out; the list loads when they sign in.
  useEffect(() => {
    if (ready && !userId && !prompted) {
      setPrompted(true);
      openAuth();
    }
  }, [openAuth, prompted, ready, userId]);

  useEffect(() => {
    if (!userId) { setItems(null); return; }
    let cancelled = false;
    setFailed(false);
    fetch("/api/rentals/me", { cache: "no-store" })
      .then(async (response) => {
        if (response.status === 401) {
          setUser(null);
          setPrompted(false);
          return;
        }
        if (!response.ok) throw new Error(String(response.status));
        const body = (await response.json()) as { items: MemberRentalListItem[]; page: number; hasMore: boolean };
        if (cancelled) return;
        setItems(body.items);
        setPage(body.page);
        setHasMore(body.hasMore);
      })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [setUser, userId]);

  const loadMore = async () => {
    const next = page + 1;
    try {
      const response = await fetch(`/api/rentals/me?page=${next}`, { cache: "no-store" });
      if (!response.ok) throw new Error(String(response.status));
      const body = (await response.json()) as { items: MemberRentalListItem[]; page: number; hasMore: boolean };
      setItems((current) => [...(current ?? []), ...body.items]);
      setPage(body.page);
      setHasMore(body.hasMore);
    } catch {
      setFailed(true);
    }
  };

  if (!api.session.ready) return <p role="status">لحظة…</p>;
  if (!userId) {
    return <div className="rn-empty">
      <p>سجّل الدخول برقم جوالك لعرض حجوزات مرافقك.</p>
      <button type="button" className="button button-primary" onClick={api.openAuth}>تسجيل الدخول</button>
    </div>;
  }
  if (failed && items === null) return <p className="rn-wiz-error" role="alert">تعذّر تحميل حجوزاتك. حدّث الصفحة.</p>;
  if (items === null) return <p role="status">نحمّل حجوزاتك…</p>;
  if (items.length === 0) {
    return <div className="rn-empty">
      <h2>لا توجد حجوزات بعد.</h2>
      <a className="button button-primary" href="/rentals">تصفّح المرافق</a>
    </div>;
  }
  return <>
    <div className="rn-account-list">
      {items.map((item) => <a key={`${item.kind}-${item.id}`} className="rn-account-card" href={statusHref(item)}>
        <div className="rn-account-top">
          <h2>{item.service.name_ar}</h2>
          <span className="rn-kind">{item.kind === "BOOKING" ? "حجز" : "طلب عرض سعر"}</span>
          <span className={`rn-status rn-status-${statusTone(item) || "plain"}`}>{statusLabel(item)}</span>
        </div>
        <div className="rn-account-meta">
          <span>أُنشئ {dateLabel(item.created_at)}</span>
          {item.first_slot && <span>{dateLabel(item.first_slot.date)} · {item.first_slot.start_time}</span>}
          {item.kind === "BOOKING" && item.total != null && <span>{money(item.total)}</span>}
          {item.kind === "QUOTE" && item.offer_amount != null && <span>العرض: {money(item.offer_amount)}</span>}
        </div>
      </a>)}
    </div>
    {hasMore && <div className="rn-actions">
      <button type="button" className="button" onClick={() => void loadMore()}>تحميل المزيد</button>
    </div>}
    {failed && <p className="rn-wiz-error" role="alert">تعذّر تحميل المزيد. حاول بعد قليل.</p>}
  </>;
}
