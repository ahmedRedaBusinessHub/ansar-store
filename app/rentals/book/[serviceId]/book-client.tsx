"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import SlotPicker from "@/components/rentals/slot-picker";
import AddonList from "@/components/rentals/addon-list";
import QuestionField from "@/components/rentals/question-field";
import { StoreShell, type StoreShellApi } from "@/components/store-shell";
import {
  answerPayload,
  nextAfterCreate,
  parseRentalDraft,
  questionOptions,
  rentalDraftKey,
  rentalErrorMessage,
  validateAnswers,
  type RentalBookingCreated,
  type RentalDraft,
  type RentalPricePreview,
  type RentalServiceDetail,
  type RentalTerms,
} from "@/lib/rentals";
import type { StoreData } from "@/lib/types";
import "@/components/rental-account.css";

type Step = "slots" | "addons" | "questions" | "review";

const STEP_LABELS: Record<Step, string> = {
  slots: "المواعيد",
  addons: "الإضافات",
  questions: "الأسئلة",
  review: "المراجعة والدفع",
};

const MONEY = new Intl.NumberFormat("ar-SA", { maximumFractionDigits: 2 });

function formatMoneySar(amount: string | number): string {
  const num = typeof amount === "number" ? amount : Number(amount);
  if (!Number.isFinite(num)) return "0 ر.س";
  return `${MONEY.format(num)} ر.س`;
}

function formatPrice(price: string): string {
  const value = Number(price);
  if (!Number.isFinite(value) || value <= 0) return "مجاني";
  return `${MONEY.format(value)} ر.س`;
}

/** Arabic display text for one snapshot answer (wizard review). */
function answerDisplay(
  question: RentalServiceDetail["questions"][number],
  raw: unknown,
): string | null {
  switch (question.type) {
    case "YES_NO":
      return raw === true ? "نعم" : raw === false ? "لا" : null;
    case "MULTI_CHOICE": {
      if (!Array.isArray(raw) || raw.length === 0) return null;
      const labels = questionOptions(question);
      return raw
        .filter((id): id is string => typeof id === "string")
        .map((id) => labels.find((option) => option.id === id)?.label_ar ?? id)
        .join("، ");
    }
    case "SINGLE_CHOICE": {
      if (typeof raw !== "string" || raw === "") return null;
      return questionOptions(question).find((option) => option.id === raw)?.label_ar ?? raw;
    }
    default: {
      if (raw === undefined || raw === null || raw === "") return null;
      return String(raw);
    }
  }
}

export default function BookClient({
  store,
  service,
  terms,
}: {
  store: StoreData;
  service: RentalServiceDetail;
  terms: RentalTerms | null;
}) {
  const [query, setQuery] = useState("");

  return (
    <StoreShell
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
      {(api) => (
        <main id="main-content" className="section-shell rn-page">
          <nav className="rn-breadcrumb" aria-label="مسار التنقل">
            <a href="/rentals">تأجير المرافق</a>
            <span aria-hidden="true">/</span>
            <a href={`/rentals/service/${service.id}`}>{service.name_ar}</a>
            <span aria-hidden="true">/</span>
            <span aria-current="page">حجز مرفق</span>
          </nav>
          <BookWizard service={service} terms={terms} api={api} />
          <p className="rn-back">
            <a href={`/rentals/service/${service.id}`}>
              <ArrowLeft size={17} /> عودة إلى الخدمة
            </a>
          </p>
        </main>
      )}
    </StoreShell>
  );
}

function BookWizard({
  service,
  terms,
  api,
}: {
  service: RentalServiceDetail;
  terms: RentalTerms | null;
  api: StoreShellApi;
}) {
  const steps = useMemo<Step[]>(
    () => [
      "slots",
      ...(service.addons.length > 0 ? (["addons"] as Step[]) : []),
      ...(service.questions.length > 0 ? (["questions"] as Step[]) : []),
      "review",
    ],
    [service.addons.length, service.questions.length],
  );

  const [step, setStep] = useState<Step>(steps[0]);
  const [slotIds, setSlotIds] = useState<string[]>([]);
  const [addons, setAddons] = useState<Record<string, number>>({});
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [answerErrors, setAnswerErrors] = useState<Record<string, string>>({});
  const [couponCode, setCouponCode] = useState("");
  const [pointsToSpend, setPointsToSpend] = useState<number>(0);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<RentalPricePreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const [pendingStep, setPendingStep] = useState<Step | null>(null);
  const [resumePay, setResumePay] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);

  const apiRef = useRef(api);
  apiRef.current = api;
  const signedIn = api.session.user !== null;
  const userPoints = api.session.user?.points ?? 0;

  // Restore draft from sessionStorage on mount
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = sessionStorage.getItem(rentalDraftKey(service.id));
      const draft = parseRentalDraft(raw);
      if (draft) {
        if (Array.isArray(draft.slotIds)) setSlotIds(draft.slotIds);
        if (draft.addons && typeof draft.addons === "object") setAddons(draft.addons);
        if (draft.answers && typeof draft.answers === "object") setAnswers(draft.answers);
        if (draft.step && steps.includes(draft.step as Step)) {
          setStep(draft.step as Step);
        }
      }
    } catch {
      // Ignore sessionStorage errors
    } finally {
      setDraftRestored(true);
    }
  }, [service.id, steps]);

  // If user arrived signed out with a draft on a step beyond slots, gate it to slots & prompt login
  useEffect(() => {
    if (!draftRestored) return;
    if (api.session.ready && !api.session.user && step !== "slots") {
      setPendingStep(step);
      setStep("slots");
      api.openAuth();
    }
  }, [draftRestored, api.session.ready, api.session.user, step, api]);

  // Sync draft to sessionStorage on changes
  useEffect(() => {
    if (!draftRestored || typeof window === "undefined") return;
    try {
      const draft: RentalDraft = {
        slotIds,
        addons,
        answers,
        step,
      };
      sessionStorage.setItem(rentalDraftKey(service.id), JSON.stringify(draft));
    } catch {
      // Ignore quota/sessionStorage errors
    }
  }, [draftRestored, service.id, slotIds, addons, answers, step]);

  // Step transitions
  const goTo = (target: Step) => {
    setError(null);
    if (!signedIn && step === "slots") {
      setPendingStep(target);
      api.openAuth();
      return;
    }
    setStep(target);
  };

  // Resume navigation after sign in
  useEffect(() => {
    if (pendingStep && signedIn) {
      const target = pendingStep;
      setPendingStep(null);
      setStep(target);
    }
  }, [pendingStep, signedIn]);

  // Debounced price preview in review step (400ms)
  useEffect(() => {
    if (step !== "review") return;
    if (!signedIn) {
      setPendingStep("review");
      apiRef.current.openAuth();
      return;
    }
    if (slotIds.length === 0) return;

    const controller = new AbortController();
    const timer = setTimeout(() => {
      void (async () => {
        setPreviewLoading(true);
        setPreviewError(null);
        try {
          const payload = {
            serviceId: service.id,
            slotIds,
            addons: Object.entries(addons).map(([addonId, quantity]) => ({ addonId, quantity })),
            answers: answerPayload(service.questions, answers),
            ...(couponCode.trim() ? { couponCode: couponCode.trim() } : {}),
            ...(pointsToSpend > 0 ? { pointsToSpend } : {}),
          };

          const response = await fetch("/api/rentals/bookings/preview", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
            signal: controller.signal,
          });

          if (response.status === 401) {
            apiRef.current.session.setUser(null);
            setPendingStep("review");
            apiRef.current.openAuth();
            return;
          }

          const data = await response.json();
          if (!response.ok) {
            const { message, backToSlots } = rentalErrorMessage(data?.code);
            setPreviewError(message);
            if (backToSlots) {
              setError(message);
              setStep("slots");
              setReloadKey((k) => k + 1);
            }
            return;
          }

          setPreview(data as RentalPricePreview);
        } catch (cause) {
          if ((cause as { name?: string } | null)?.name === "AbortError") return;
          setPreviewError("تعذّر حساب الإجمالي. تحقق من اتصالك وحاول مجددًا.");
        } finally {
          if (!controller.signal.aborted) {
            setPreviewLoading(false);
          }
        }
      })();
    }, 400);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    step,
    signedIn,
    service.id,
    slotIds,
    addons,
    answers,
    service.questions,
    couponCode,
    pointsToSpend,
  ]);

  const validateQuestions = () => {
    const errors = validateAnswers(service.questions, answers);
    setAnswerErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleCreateBooking = async () => {
    if (busy) return;
    if (slotIds.length === 0) {
      setStep("slots");
      return;
    }
    if (!validateQuestions()) {
      if (steps.includes("questions")) setStep("questions");
      return;
    }
    if (!terms) {
      setError("لا توجد شروط وأحكام منشورة حاليًا. حاول لاحقًا.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const payload = {
        serviceId: service.id,
        slotIds,
        addons: Object.entries(addons).map(([addonId, quantity]) => ({ addonId, quantity })),
        answers: answerPayload(service.questions, answers),
        ...(couponCode.trim() ? { couponCode: couponCode.trim() } : {}),
        ...(pointsToSpend > 0 ? { pointsToSpend } : {}),
        termsId: terms.id,
        acceptTerms: true,
      };

      const response = await fetch("/api/rentals/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (response.status === 401) {
        api.session.setUser(null);
        setResumePay(true);
        api.openAuth();
        return;
      }

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const { message, backToSlots } = rentalErrorMessage(data?.code);
        setError(message);
        if (backToSlots) {
          setStep("slots");
          setReloadKey((k) => k + 1);
        }
        return;
      }

      const created = data as RentalBookingCreated;

      // Clear draft on successful booking
      try {
        sessionStorage.removeItem(rentalDraftKey(service.id));
      } catch {
        // Ignore
      }

      const target =
        nextAfterCreate(created) +
        (created.requiresPayment ? `&s=${service.id}` : "");
      window.location.assign(target);
    } catch {
      setError(rentalErrorMessage(null).message);
    } finally {
      setBusy(false);
    }
  };

  // Resume payment attempt after re-authenticating
  useEffect(() => {
    if (resumePay && signedIn) {
      setResumePay(false);
      void handleCreateBooking();
    }
  }, [resumePay, signedIn]); // eslint-disable-line react-hooks/exhaustive-deps

  const addonLines = Object.entries(addons).filter(([, quantity]) => quantity > 0);
  const canSubmit =
    termsAccepted && terms !== null && !busy && !previewLoading && preview !== null && slotIds.length > 0;

  return (
    <article className="rn-detail rn-book-wizard">
      <h1>حجز مرفق — {service.name_ar}</h1>
      <ol className="rn-wiz-steps" aria-label="خطوات الحجز">
        {steps.map((entry) => (
          <li
            key={entry}
            className="rn-step-chip"
            aria-current={entry === step ? "step" : undefined}
          >
            {STEP_LABELS[entry]}
          </li>
        ))}
      </ol>

      {/* Step 1: Slots */}
      {step === "slots" && (
        <section aria-labelledby="rn-book-slots-title">
          <h2 id="rn-book-slots-title" className="sr-only">
            اختيار المواعيد
          </h2>
          {error && (
            <p className="rn-wiz-error" role="alert" style={{ marginBlock: "12px" }}>
              {error}
            </p>
          )}
          <SlotPicker
            serviceId={service.id}
            value={slotIds}
            onChange={(ids) => {
              setSlotIds(ids);
              if (error) setError(null);
            }}
            onNext={() => {
              if (slotIds.length === 0) return;
              const nextStep = steps[steps.indexOf("slots") + 1];
              goTo(nextStep);
            }}
            reloadKey={reloadKey}
          />
        </section>
      )}

      {/* Step 2: Add-ons (if applicable) */}
      {step === "addons" && (
        <>
          <section aria-labelledby="rn-book-addons-title">
            <h2 id="rn-book-addons-title">الإضافات</h2>
            <p className="rn-note">
              اختر الإضافات المناسبة لحجزك. بعض الإضافات مجانية حسب المواعيد المحددة.
            </p>
            {error && (
              <p className="rn-wiz-error" role="alert" style={{ marginBlock: "12px" }}>
                {error}
              </p>
            )}
            <AddonList
              addons={service.addons}
              slotCount={slotIds.length}
              mode="direct"
              value={addons}
              onChange={setAddons}
            />
          </section>
          <div className="rn-wiz-footer">
            <span className="rn-wiz-note">
              {addonLines.length > 0 ? `${addonLines.length} إضافة مختارة` : "لم تختر إضافات بعد"}
            </span>
            <span className="rn-wiz-spacer" />
            <button
              type="button"
              className="button"
              onClick={() => setStep(steps[steps.indexOf(step) - 1])}
            >
              السابق
            </button>
            <button
              type="button"
              className="button button-primary"
              onClick={() => goTo(steps[steps.indexOf(step) + 1])}
            >
              التالي
            </button>
          </div>
        </>
      )}

      {/* Step 3: Questions (if applicable) */}
      {step === "questions" && (
        <>
          <section aria-labelledby="rn-book-questions-title">
            <h2 id="rn-book-questions-title">أسئلة الخدمة</h2>
            {error && (
              <p className="rn-wiz-error" role="alert" style={{ marginBlock: "12px" }}>
                {error}
              </p>
            )}
            <div className="rn-questions">
              {service.questions.map((question) => (
                <QuestionField
                  key={question.question_id}
                  question={question}
                  value={answers[question.question_id]}
                  error={answerErrors[question.question_id]}
                  onChange={(value) => {
                    setAnswers((current) => ({
                      ...current,
                      [question.question_id]: value,
                    }));
                    setAnswerErrors((current) => {
                      if (!(question.question_id in current)) return current;
                      const next = { ...current };
                      delete next[question.question_id];
                      return next;
                    });
                  }}
                />
              ))}
            </div>
          </section>
          <div className="rn-wiz-footer">
            <span className="rn-wiz-spacer" />
            <button
              type="button"
              className="button"
              onClick={() => setStep(steps[steps.indexOf(step) - 1])}
            >
              السابق
            </button>
            <button
              type="button"
              className="button button-primary"
              onClick={() => {
                if (validateQuestions()) {
                  goTo(steps[steps.indexOf(step) + 1]);
                }
              }}
            >
              التالي
            </button>
          </div>
        </>
      )}

      {/* Step 4: Review and Pay */}
      {step === "review" && (
        <>
          <section aria-labelledby="rn-book-review-title" className="rn-review">
            <h2 id="rn-book-review-title">المراجعة والدفع</h2>

            {/* Selected slots summary */}
            <div className="rn-review-section">
              <h3>المواعيد المحددة ({preview?.slots ? preview.slots.length : slotIds.length})</h3>
              {preview?.slots && preview.slots.length > 0 ? (
                <ul className="rn-lines">
                  {preview.slots.map((s) => (
                    <li key={s.slot_id} className="rn-line">
                      <span>
                        {s.date} · {s.start_time} - {s.end_time}
                      </span>
                      <span className="rn-wiz-spacer" />
                      <span>{formatPrice(s.price)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rn-note">تم اختيار {slotIds.length} موعد.</p>
              )}
            </div>

            {/* Selected add-ons summary */}
            <div className="rn-review-section">
              <h3>الإضافات</h3>
              {preview?.addons && preview.addons.some((a) => a.quantity > 0) ? (
                <ul className="rn-lines">
                  {preview.addons
                    .filter((a) => a.quantity > 0)
                    .map((a) => (
                      <li key={a.addon_id} className="rn-line">
                        <span>
                          {a.name_ar} × {a.quantity} {a.unit_ar}
                        </span>
                        {a.free_allowance > 0 && (
                          <span className="rn-line-label">({a.free_allowance} مجانًا)</span>
                        )}
                        <span className="rn-wiz-spacer" />
                        <span>{formatPrice(a.line_total)}</span>
                      </li>
                    ))}
                </ul>
              ) : (
                <p className="rn-note">لا إضافات.</p>
              )}
            </div>

            {/* Answers summary */}
            <div className="rn-review-section">
              <h3>الإجابات</h3>
              {service.questions.length === 0 ? (
                <p className="rn-note">لا أسئلة.</p>
              ) : (
                <ul className="rn-lines">
                  {service.questions.map((question) => {
                    const display = answerDisplay(question, answers[question.question_id]);
                    return display === null ? null : (
                      <li key={question.question_id} className="rn-line">
                        <span className="rn-line-label">{question.label_ar}:</span>
                        <span>{display}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Discount: Coupon and Loyalty Points */}
            <div className="rn-review-section">
              <h3>الخصم ونقاط الولاء</h3>
              <div style={{ display: "grid", gap: "14px" }}>
                <div>
                  <label
                    className="rn-question-label"
                    htmlFor="rn-coupon-code"
                    style={{ marginBottom: "6px" }}
                  >
                    رمز الخصم
                  </label>
                  <input
                    id="rn-coupon-code"
                    type="text"
                    dir="ltr"
                    maxLength={40}
                    value={couponCode}
                    placeholder="أدخل رمز الخصم إن وجد"
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    style={{
                      width: "100%",
                      maxWidth: "340px",
                      padding: "8px 12px",
                      border: "1px solid var(--line, #e4e7e2)",
                      borderRadius: "10px",
                      background: "var(--surface, #fff)",
                      font: "inherit",
                    }}
                  />
                  {preview?.coupon_message && (
                    <p
                      className="rn-wiz-note"
                      style={{
                        color: preview.coupon_valid ? "var(--green, #17533d)" : "#b3261e",
                        marginTop: "6px",
                      }}
                    >
                      {preview.coupon_message}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    className="rn-question-label"
                    htmlFor="rn-points-spend"
                    style={{ marginBottom: "6px" }}
                  >
                    استبدال نقاط الولاء
                    <span className="rn-wiz-note" style={{ fontWeight: 400, marginInlineStart: "6px" }}>
                      {userPoints > 0
                        ? `(رصيدك: ${MONEY.format(userPoints)} نقطة)`
                        : "(رصيدك: 0 نقطة)"}
                    </span>
                  </label>
                  <input
                    id="rn-points-spend"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={userPoints > 0 ? userPoints : undefined}
                    step={1}
                    value={pointsToSpend === 0 ? "" : pointsToSpend}
                    placeholder="0"
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      if (!raw) {
                        setPointsToSpend(0);
                        return;
                      }
                      const num = Math.max(0, Math.trunc(Number(raw)));
                      if (!Number.isFinite(num)) return;
                      if (userPoints > 0 && num > userPoints) {
                        setPointsToSpend(userPoints);
                      } else {
                        setPointsToSpend(num);
                      }
                    }}
                    style={{
                      width: "100%",
                      maxWidth: "340px",
                      padding: "8px 12px",
                      border: "1px solid var(--line, #e4e7e2)",
                      borderRadius: "10px",
                      background: "var(--surface, #fff)",
                      font: "inherit",
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Cost breakdown */}
            <div className="rn-review-section">
              <h3>ملخص التكلفة</h3>
              {previewLoading && !preview ? (
                <p className="rn-note">جارٍ حساب الإجمالي…</p>
              ) : preview ? (
                <dl className="rn-kv">
                  <div className="rn-kv-row">
                    <dt>المجموع الفرعي للمواعيد</dt>
                    <dd>{formatMoneySar(preview.slots_subtotal)}</dd>
                  </div>
                  {Number(preview.addons_subtotal) > 0 && (
                    <div className="rn-kv-row">
                      <dt>المجموع الفرعي للإضافات</dt>
                      <dd>{formatMoneySar(preview.addons_subtotal)}</dd>
                    </div>
                  )}
                  {Number(preview.discount.coupon) > 0 && (
                    <div className="rn-kv-row">
                      <dt>خصم رمز القسيمة</dt>
                      <dd style={{ color: "var(--green, #17533d)" }}>
                        - {formatMoneySar(preview.discount.coupon)}
                      </dd>
                    </div>
                  )}
                  {Number(preview.discount.points_value) > 0 && (
                    <div className="rn-kv-row">
                      <dt>خصم النقاط ({preview.discount.points_spent} نقطة)</dt>
                      <dd style={{ color: "var(--green, #17533d)" }}>
                        - {formatMoneySar(preview.discount.points_value)}
                      </dd>
                    </div>
                  )}
                  <div className="rn-kv-row rn-kv-total">
                    <dt>الإجمالي النهائي</dt>
                    <dd>
                      {Number(preview.total) === 0 ? "مجاني" : formatMoneySar(preview.total)}
                    </dd>
                  </div>
                </dl>
              ) : (
                <p className="rn-note">تعذّر تحميل تفاصيل التكلفة.</p>
              )}
            </div>

            {/* Terms and conditions agreement */}
            <div className="rn-review-section">
              <h3>الشروط والأحكام</h3>
              {terms ? (
                <label className="rn-terms-check">
                  <input
                    type="checkbox"
                    checked={termsAccepted}
                    onChange={(event) => setTermsAccepted(event.target.checked)}
                  />
                  <span>
                    أوافق على{" "}
                    <a href="/rentals/terms" target="_blank" rel="noopener noreferrer">
                      الشروط والأحكام
                    </a>{" "}
                    الخاصة بتأجير المرافق.
                  </span>
                </label>
              ) : (
                <p className="rn-wiz-error" role="alert">
                  لا توجد شروط وأحكام منشورة حاليًا. حاول لاحقًا.
                </p>
              )}
            </div>

            {previewError && (
              <p className="rn-wiz-error" role="alert">
                {previewError}
              </p>
            )}
            {error && (
              <p className="rn-wiz-error" role="alert">
                {error}
              </p>
            )}
          </section>

          <div className="rn-wiz-footer">
            <span className="rn-wiz-subtotal">
              الإجمالي:{" "}
              {previewLoading
                ? "جارٍ الحساب…"
                : !preview
                  ? "—"
                  : Number(preview.total) === 0
                    ? "مجاني"
                    : formatMoneySar(preview.total)}
            </span>
            <span className="rn-wiz-spacer" />
            <button
              type="button"
              className="button"
              onClick={() => setStep(steps[steps.indexOf(step) - 1])}
            >
              السابق
            </button>
            <button
              type="button"
              className="button button-primary"
              disabled={!canSubmit}
              onClick={() => void handleCreateBooking()}
            >
              {busy
                ? "جارٍ المعالجة…"
                : preview && Number(preview.total) === 0
                  ? "تأكيد الحجز"
                  : "الانتقال إلى الدفع"}
            </button>
          </div>
        </>
      )}
    </article>
  );
}
