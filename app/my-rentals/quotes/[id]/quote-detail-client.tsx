"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, MapPin, Navigation } from "lucide-react";
import { quoteStatusLabel, type MemberQuoteDetail, type MemberActivityEntry, type RentalQuoteStatus } from "@/lib/rentals";
import type { StoreData } from "@/lib/types";
import { StoreShell, type StoreShellApi } from "@/components/store-shell";
import { dateLabel, dateTimeLabel, money, quoteStatusTone } from "../../account-view";

/** Quote statuses the member may still cancel (2026-11-05 spec §11 — until CONFIRMED). */
const CANCELLABLE: RentalQuoteStatus[] = ["NEW", "IN_CONTACT", "OFFER_SENT"];

/** Client half of /my-rentals/quotes/[id]: snapshot, status, timeline, messages, offer, cancel. */
export default function QuoteDetailClient({ store, id }: { store: StoreData; id: string }) {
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
      <nav className="rn-breadcrumb" aria-label="مسار التنقل">
        <a href="/my-rentals">حجوزات المرافق</a><span aria-hidden="true">/</span><span aria-current="page">تفاصيل طلب عرض السعر</span>
      </nav>
      <QuoteDetail id={id} api={api} />
      <p className="rn-back"><a href="/my-rentals"><ArrowLeft size={17} /> كل الحجوزات</a></p>
    </main>}
  </StoreShell>;
}

function QuoteDetail({ id, api }: { id: string; api: StoreShellApi }) {
  const [detail, setDetail] = useState<MemberQuoteDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const [prompted, setPrompted] = useState(false);
  const [version, setVersion] = useState(0);
  const userId = api.session.user?.id ?? null;
  const ready = api.session.ready;
  const openAuth = api.openAuth;
  const setUser = api.session.setUser;

  useEffect(() => {
    if (ready && !userId && !prompted) {
      setPrompted(true);
      openAuth();
    }
  }, [openAuth, prompted, ready, userId]);

  useEffect(() => {
    if (!userId) { setDetail(null); return; }
    let cancelled = false;
    setFailed(false);
    fetch(`/api/rentals/quote-requests/${id}`, { cache: "no-store" })
      .then(async (response) => {
        if (response.status === 401) {
          setUser(null);
          setPrompted(false);
          return;
        }
        if (!response.ok) throw new Error(String(response.status));
        const body = (await response.json()) as MemberQuoteDetail;
        if (!cancelled) setDetail(body);
      })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [id, setUser, userId, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  if (!api.session.ready) return <p role="status">لحظة…</p>;
  if (!userId) {
    return <div className="rn-empty">
      <p>سجّل الدخول برقم جوالك لعرض تفاصيل الطلب.</p>
      <button type="button" className="button button-primary" onClick={api.openAuth}>تسجيل الدخول</button>
    </div>;
  }
  if (failed) return <p className="rn-wiz-error" role="alert">تعذّر تحميل الطلب. حدّث الصفحة.</p>;
  if (detail === null) return <p role="status">نحمّل الطلب…</p>;

  const tone = quoteStatusTone(detail.status);
  const mapsUrl = detail.branch.latitude != null && detail.branch.longitude != null
    ? `https://www.google.com/maps?q=${detail.branch.latitude},${detail.branch.longitude}`
    : null;
  const cancellable = CANCELLABLE.includes(detail.status as RentalQuoteStatus);

  return <article className="rn-detail" style={{ marginTop: 16 }}>
    <div className="rn-account-top">
      <h1 style={{ flex: 1, margin: 0 }}>{detail.service.name_ar}</h1>
      <span className={`rn-status rn-status-${tone || "plain"}`}>{quoteStatusLabel(detail.status)}</span>
    </div>
    <p className="rn-note">أُنشئ الطلب {dateLabel(detail.created_at)}.</p>
    {detail.close_reason && <p className="rn-banner-wait" role="status">أُغلق الطلب: {detail.close_reason}</p>}

    <CancelQuote id={detail.id} cancellable={cancellable} onDone={reload} />

    {detail.offer && <section className="rn-panel rn-offer" aria-label="العرض المُقدَّم">
      <h2>العرض المُقدَّم</h2>
      <dl className="rn-kv">
        <div className="rn-kv-row rn-kv-total"><dt>المبلغ</dt><dd>{money(detail.offer.amount)}</dd></div>
        {detail.offer.event_at && <div className="rn-kv-row"><dt>الموعد المقترح</dt><dd>{dateTimeLabel(detail.offer.event_at)}</dd></div>}
        {detail.offer.details && <div className="rn-kv-row"><dt>التفاصيل</dt><dd style={{ fontWeight: 400 }}>{detail.offer.details}</dd></div>}
        {detail.offer.expires_at && <div className="rn-kv-row"><dt>صالح حتى</dt><dd>{dateTimeLabel(detail.offer.expires_at)}</dd></div>}
      </dl>
      {detail.offer.sent_at && <p className="rn-note" style={{ margin: 0 }}>أُرسل العرض {dateTimeLabel(detail.offer.sent_at)}. لتأكيد العرض أو الاستفسار عنه، تواصل مع الفريق أو عبر التطبيق.</p>}
    </section>}

    <section className="rn-panel" aria-label="الموقع">
      <h2>الموقع</h2>
      <p style={{ display: "flex", gap: 8, alignItems: "center", margin: 0, color: "var(--muted, #68726b)" }}><MapPin size={15} /> {detail.branch.name_ar}</p>
      {detail.branch.address_ar && <p style={{ margin: 0, color: "var(--muted, #68726b)" }}>{detail.branch.address_ar}</p>}
      {mapsUrl && <a className="rn-map-link" href={mapsUrl} target="_blank" rel="noopener noreferrer"><Navigation size={15} /> عرض الموقع على الخريطة</a>}
    </section>

    {detail.addons.length > 0 && <section className="rn-panel" aria-label="الإضافات">
      <h2>الإضافات</h2>
      <ul className="rn-lines">
        {detail.addons.map((addon) => <li key={addon.addon_id} className="rn-line">
          <span>{addon.name_ar}</span>
          <span aria-label="الكمية">× {addon.quantity}</span>
          <span className="rn-addon-unit" style={{ marginInlineStart: "auto" }}>{addon.unit_ar}</span>
        </li>)}
      </ul>
    </section>}

    {detail.answers.length > 0 && <section className="rn-panel" aria-label="الإجابات">
      <h2>الإجابات</h2>
      <ul className="rn-lines">
        {detail.answers.map((answer) => <li key={answer.question_id} className="rn-line">
          <span className="rn-line-label">{answer.label_ar}</span>
          <span>{answer.display_ar}</span>
        </li>)}
      </ul>
    </section>}

    <Timeline activity={detail.activity} />
  </article>;
}

/** The customer-visible timeline, staff messages highlighted. */
function Timeline({ activity }: { activity: MemberActivityEntry[] }) {
  if (activity.length === 0) return null;
  return <section className="rn-panel" aria-label="السجل">
    <h2>السجل</h2>
    <ul className="rn-timeline">
      {activity.map((entry, index) => <li key={index} className={`rn-timeline-item${entry.type === "MESSAGE" ? " rn-msg" : ""}`}>
        {entry.type === "MESSAGE" && <strong>رسالة من الفريق</strong>}
        {entry.body && <span>{entry.body}</span>}
        <span className="rn-timeline-time">{dateTimeLabel(entry.created_at)}</span>
      </li>)}
    </ul>
  </section>;
}

/** "إلغاء الطلب" until CONFIRMED (2026-11-05 spec §11). */
function CancelQuote({ id, cancellable, onDone }: { id: string; cancellable: boolean; onDone: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [cancelled, setCancelled] = useState(false);

  if (cancelled) {
    return <p className="rn-banner-wait" role="status">أُلغي الطلب.</p>;
  }
  if (!cancellable) return null;

  const cancel = async () => {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/rentals/quote-requests/${id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const body = (await response.json().catch(() => ({}))) as { code?: string };
      if (response.ok) {
        setCancelled(true);
        onDone();
        return;
      }
      setMessage(body.code === "INVALID_STATE"
        ? "لا يمكن إلغاء الطلب في هذه المرحلة."
        : "تعذّر إلغاء الطلب الآن. حاول بعد قليل.");
    } catch {
      setMessage("تعذّر الاتصال. تحقق من الإنترنت.");
    } finally {
      setBusy(false);
    }
  };

  return <section className="rn-panel" aria-label="إلغاء الطلب">
    <h2>إلغاء الطلب</h2>
    {message && <p className="rn-wiz-error" role="alert">{message}</p>}
    {confirming
      ? <div className="rn-actions">
          <p style={{ flexBasis: "100%", margin: 0 }}>هل تريد إلغاء طلب عرض السعر؟</p>
          <button type="button" className="button button-primary" disabled={busy} onClick={() => void cancel()}>
            {busy ? "لحظة…" : "تأكيد الإلغاء"}
          </button>
          <button type="button" className="text-button" onClick={() => setConfirming(false)}>تراجع</button>
        </div>
      : <div className="rn-actions">
          <button type="button" className="text-button" onClick={() => setConfirming(true)}>إلغاء الطلب</button>
        </div>}
  </section>;
}
