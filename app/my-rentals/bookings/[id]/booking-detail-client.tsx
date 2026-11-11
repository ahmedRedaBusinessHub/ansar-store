"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, MapPin, Navigation } from "lucide-react";
import { rentalStatusLabel, type MemberBookingDetail, type MemberActivityEntry } from "@/lib/rentals";
import type { StoreData } from "@/lib/types";
import { StoreShell, type StoreShellApi } from "@/components/store-shell";
import { bookingStatusTone, dateLabel, dateTimeLabel, money } from "../../account-view";

/** Client half of /my-rentals/bookings/[id]: snapshot, totals, timeline, messages, cancellation, payment. */
export default function BookingDetailClient({ store, id }: { store: StoreData; id: string }) {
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
        <a href="/my-rentals">حجوزات المرافق</a><span aria-hidden="true">/</span><span aria-current="page">تفاصيل الحجز</span>
      </nav>
      <BookingDetail id={id} api={api} />
      <p className="rn-back"><a href="/my-rentals"><ArrowLeft size={17} /> كل الحجوزات</a></p>
    </main>}
  </StoreShell>;
}

function BookingDetail({ id, api }: { id: string; api: StoreShellApi }) {
  const [detail, setDetail] = useState<MemberBookingDetail | null>(null);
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
    fetch(`/api/rentals/bookings/${id}`, { cache: "no-store" })
      .then(async (response) => {
        if (response.status === 401) {
          setUser(null);
          setPrompted(false);
          return;
        }
        if (!response.ok) throw new Error(String(response.status));
        const body = (await response.json()) as MemberBookingDetail;
        if (!cancelled) setDetail(body);
      })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [id, setUser, userId, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  if (!api.session.ready) return <p role="status">لحظة…</p>;
  if (!userId) {
    return <div className="rn-empty">
      <p>سجّل الدخول برقم جوالك لعرض تفاصيل الحجز.</p>
      <button type="button" className="button button-primary" onClick={api.openAuth}>تسجيل الدخول</button>
    </div>;
  }
  if (failed) return <p className="rn-wiz-error" role="alert">تعذّر تحميل الحجز. حدّث الصفحة.</p>;
  if (detail === null) return <p role="status">نحمّل الحجز…</p>;

  const tone = bookingStatusTone(detail.status);
  const mapsUrl = detail.branch.latitude != null && detail.branch.longitude != null
    ? `https://www.google.com/maps?q=${detail.branch.latitude},${detail.branch.longitude}`
    : null;
  const holdLive = detail.hold_expires_at !== null && new Date(detail.hold_expires_at).getTime() > Date.now();
  const holdLabel = detail.hold_expires_at ? dateTimeLabel(detail.hold_expires_at) : null;

  return <article className="rn-detail" style={{ marginTop: 16 }}>
    <div className="rn-account-top">
      <h1 style={{ flex: 1, margin: 0 }}>{detail.service.name_ar}</h1>
      <span className={`rn-status rn-status-${tone || "plain"}`}>{rentalStatusLabel(detail.status)}</span>
    </div>

    {detail.status === "PENDING_PAYMENT" && (holdLive
      ? <div className="rn-actions">
          <a
            className="button button-primary"
            href={`/checkout/tickets/pay?rental=${encodeURIComponent(detail.id)}&s=${encodeURIComponent(detail.service.id)}`}
          >أكمل الدفع</a>
          <span className="rn-note">المواعيد محجوزة لك حتى {holdLabel}.</span>
        </div>
      : <p className="rn-banner-wait" role="status">انتهت مهلة الحجز. ابدأ حجزًا جديدًا من صفحة الخدمة.</p>)}
    {detail.paid_at && <p className="rn-note">تم الدفع {dateTimeLabel(detail.paid_at)}.</p>}
    {detail.cancelled_at && <p className="rn-note">أُلغي الحجز {dateTimeLabel(detail.cancelled_at)}.</p>}

    <CancellationPanel detail={detail} onDone={reload} />

    <section className="rn-panel" aria-label="الموقع">
      <h2>الموقع</h2>
      <p style={{ display: "flex", gap: 8, alignItems: "center", margin: 0, color: "var(--muted, #68726b)" }}><MapPin size={15} /> {detail.branch.name_ar}</p>
      {detail.branch.address_ar && <p style={{ margin: 0, color: "var(--muted, #68726b)" }}>{detail.branch.address_ar}</p>}
      {mapsUrl && <a className="rn-map-link" href={mapsUrl} target="_blank" rel="noopener noreferrer"><Navigation size={15} /> عرض الموقع على الخريطة</a>}
    </section>

    <section className="rn-panel" aria-label="المواعيد">
      <h2>المواعيد</h2>
      <ul className="rn-lines">
        {detail.slots.map((slot) => <li key={slot.slot_id} className="rn-line">
          <span>{dateLabel(slot.date)}</span>
          <span>{slot.start_time}–{slot.end_time}</span>
          <span style={{ marginInlineStart: "auto" }}>{money(slot.price)}</span>
        </li>)}
      </ul>
    </section>

    {detail.addons.length > 0 && <section className="rn-panel" aria-label="الإضافات">
      <h2>الإضافات</h2>
      <ul className="rn-lines">
        {detail.addons.map((addon) => <li key={addon.addon_id} className="rn-line">
          <span>{addon.name_ar}</span>
          <span aria-label="الكمية">× {addon.quantity}</span>
          <span style={{ marginInlineStart: "auto" }}>{money(addon.line_total)}</span>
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

    <section className="rn-panel" aria-label="الإجمالي">
      <h2>الإجمالي</h2>
      <dl className="rn-kv">
        <div className="rn-kv-row"><dt>المواعيد</dt><dd>{money(detail.slots_subtotal)}</dd></div>
        {detail.addons.length > 0 && <div className="rn-kv-row"><dt>الإضافات</dt><dd>{money(detail.addons_subtotal)}</dd></div>}
        {Number(detail.discount_amount) > 0 && <div className="rn-kv-row"><dt>الخصم</dt><dd>-{money(detail.discount_amount)}</dd></div>}
        {detail.points_spent > 0 && <div className="rn-kv-row"><dt>النقاط المستخدمة</dt><dd>{detail.points_spent}</dd></div>}
        <div className="rn-kv-row rn-kv-total"><dt>الإجمالي</dt><dd>{money(detail.total)}</dd></div>
        {Number(detail.refunded_amount) > 0 && <div className="rn-kv-row"><dt>المبلغ المسترد</dt><dd>{money(detail.refunded_amount)}</dd></div>}
      </dl>
      {detail.invoice_ids.length > 0 && <p className="rn-note" style={{ margin: 0 }}>الفاتورة متاحة في التطبيق.</p>}
    </section>

    <Timeline activity={detail.activity} />
  </article>;
}

/** The customer-visible timeline, staff messages highlighted. The upstream already filters staff-only entries. */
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

/** "طلب إلغاء" while allowed; a pending banner once a request exists (2026-11-05 spec §10). */
function CancellationPanel({ detail, onDone }: { detail: MemberBookingDetail; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (detail.cancellation.pending_request_id) {
    return <p className="rn-banner-wait" role="status">طلبك قيد المراجعة. سنعلمك بالقرار قريبًا.</p>;
  }
  if (!detail.cancellation.allowed) return null;

  const submit = async () => {
    if (busy || reason.trim().length === 0) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/rentals/bookings/${detail.id}/cancellation`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const body = (await response.json().catch(() => ({}))) as { code?: string };
      if (response.status === 201) {
        setMessage("استلمنا طلب الإلغاء وسنراجعه قريبًا.");
        setOpen(false);
        onDone();
        return;
      }
      setMessage(body.code === "ALREADY_REQUESTED"
        ? "لديك طلب إلغاء قيد المراجعة."
        : "تعذّر إرسال الطلب الآن. حاول بعد قليل.");
    } catch {
      setMessage("تعذّر الاتصال. تحقق من الإنترنت.");
    } finally {
      setBusy(false);
    }
  };

  return <section className="rn-panel" aria-label="طلب الإلغاء">
    <h2>إلغاء الحجز</h2>
    {message && <p className="rn-note" role="status">{message}</p>}
    {open
      ? <div className="rn-reason-form">
          <label htmlFor="rn-cancel-reason">اكتب سبب الإلغاء</label>
          <textarea
            id="rn-cancel-reason"
            maxLength={500}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            required
          />
          <div className="rn-actions">
            <button type="button" className="button button-primary" disabled={busy || reason.trim().length === 0} onClick={() => void submit()}>
              {busy ? "جارٍ الإرسال…" : "إرسال الطلب"}
            </button>
            <button type="button" className="text-button" onClick={() => setOpen(false)}>تراجع</button>
          </div>
        </div>
      : <div className="rn-actions">
          <button type="button" className="text-button" onClick={() => setOpen(true)}>طلب إلغاء</button>
        </div>}
  </section>;
}
