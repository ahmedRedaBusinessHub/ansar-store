"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft } from "lucide-react";
import AddonList from "@/components/rentals/addon-list";
import QuestionField from "@/components/rentals/question-field";
import {
  answerPayload,
  questionOptions,
  rentalErrorMessage,
  validateAnswers,
  type RentalServiceDetail,
  type RentalTerms,
} from "@/lib/rentals";
import type { StoreData } from "@/lib/types";
import { StoreShell, type StoreShellApi } from "@/components/store-shell";
import "@/components/rental-account.css";

type Step = "addons" | "questions" | "review";

const STEP_LABELS: Record<Step, string> = {
  addons: "الإضافات",
  questions: "الأسئلة",
  review: "المراجعة والإرسال",
};

/** Arabic display text for one snapshot answer (quote wizard review). */
function answerDisplay(question: RentalServiceDetail["questions"][number], raw: unknown): string | null {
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

/** Client half of /rentals/quote/[serviceId]: add-ons (no prices) → questions → review + terms → submit. */
export default function QuoteClient({
  store,
  service,
  terms,
}: {
  store: StoreData;
  service: RentalServiceDetail;
  terms: RentalTerms | null;
}) {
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
        <a href="/rentals">تأجير المرافق</a><span aria-hidden="true">/</span>
        <a href={`/rentals/service/${service.id}`}>{service.name_ar}</a><span aria-hidden="true">/</span>
        <span aria-current="page">طلب عرض سعر</span>
      </nav>
      <QuoteWizard service={service} terms={terms} api={api} />
      <p className="rn-back"><a href={`/rentals/service/${service.id}`}><ArrowLeft size={17} /> عودة إلى الخدمة</a></p>
    </main>}
  </StoreShell>;
}

function QuoteWizard({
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
      ...(service.addons.length > 0 ? (["addons"] as Step[]) : []),
      ...(service.questions.length > 0 ? (["questions"] as Step[]) : []),
      "review",
    ],
    [service.addons.length, service.questions.length],
  );
  const [step, setStep] = useState<Step>(steps[0]);
  const [addons, setAddons] = useState<Record<string, number>>({});
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [answerErrors, setAnswerErrors] = useState<Record<string, string>>({});
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Where to land after signing in (mid-flow), and whether to re-run the submit. */
  const [pendingStep, setPendingStep] = useState<Step | null>(null);
  const [resumeSubmit, setResumeSubmit] = useState(false);

  const signedIn = api.session.user !== null;
  const firstStep = steps[0];

  // Leaving the first step requires an account; after signing in the flow resumes on the same step.
  const goTo = (target: Step) => {
    if (!signedIn && step === firstStep) {
      setPendingStep(target);
      api.openAuth();
      return;
    }
    setStep(target);
  };
  useEffect(() => {
    if (pendingStep && signedIn) {
      setStep(pendingStep);
      setPendingStep(null);
    }
  }, [pendingStep, signedIn]);

  const validateQuestions = () => {
    const errors = validateAnswers(service.questions, answers);
    setAnswerErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const submit = async () => {
    if (busy) return;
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
      const response = await fetch("/api/rentals/quote-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serviceId: service.id,
          addons: Object.entries(addons).map(([addonId, quantity]) => ({ addonId, quantity })),
          answers: answerPayload(service.questions, answers),
          termsId: terms.id,
          acceptTerms: true,
        }),
      });
      const body = (await response.json().catch(() => ({}))) as { id?: string; code?: string };
      if (response.status === 401) {
        api.session.setUser(null);
        setResumeSubmit(true);
        api.openAuth();
        return;
      }
      if (!response.ok || !body.id) {
        setError(rentalErrorMessage(body?.code ?? null).message);
        return;
      }
      window.location.assign(`/my-rentals/quotes/${body.id}`);
    } catch {
      setError(rentalErrorMessage(null).message);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (resumeSubmit && signedIn) {
      setResumeSubmit(false);
      void submit();
    }
  }, [resumeSubmit, signedIn]); // eslint-disable-line react-hooks/exhaustive-deps

  const addonLines = Object.entries(addons).filter(([, quantity]) => quantity > 0);
  const canSubmit = termsAccepted && terms !== null && !busy;

  return <article className="rn-detail rn-quote">
    <h1>طلب عرض سعر — {service.name_ar}</h1>
    <ol className="rn-wiz-steps" aria-label="خطوات الطلب">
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

    {step === "addons" && <>
      <section aria-labelledby="rn-quote-addons-title">
        <h2 id="rn-quote-addons-title">الإضافات</h2>
        <p className="rn-note">اختر ما تحتاجه، وسيحدّد الفريق التفاصيل في عرض السعر.</p>
        <AddonList addons={service.addons} slotCount={0} mode="quote" value={addons} onChange={setAddons} />
      </section>
      <div className="rn-wiz-footer">
        <span className="rn-wiz-note">{addonLines.length > 0 ? `${addonLines.length} إضافة مختارة` : "لم تختر إضافات بعد"}</span>
        <span className="rn-wiz-spacer" />
        <button type="button" className="button button-primary" onClick={() => goTo(steps[steps.indexOf(step) + 1])}>التالي</button>
      </div>
    </>}

    {step === "questions" && <>
      <section aria-labelledby="rn-quote-questions-title">
        <h2 id="rn-quote-questions-title">أسئلة الخدمة</h2>
        <div className="rn-questions">
          {service.questions.map((question) => (
            <QuestionField
              key={question.question_id}
              question={question}
              value={answers[question.question_id]}
              error={answerErrors[question.question_id]}
              onChange={(value) => {
                setAnswers((current) => ({ ...current, [question.question_id]: value }));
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
        {steps.indexOf(step) > 0 && <button type="button" className="button" onClick={() => setStep(steps[steps.indexOf(step) - 1])}>السابق</button>}
        <button type="button" className="button button-primary" onClick={() => {
          if (validateQuestions()) goTo(steps[steps.indexOf(step) + 1]);
        }}>التالي</button>
      </div>
    </>}

    {step === "review" && <>
      <section aria-labelledby="rn-quote-review-title" className="rn-review">
        <h2 id="rn-quote-review-title">المراجعة والإرسال</h2>
        <div className="rn-review-section">
          <h3>الإضافات</h3>
          {addonLines.length === 0
            ? <p className="rn-note">لا إضافات.</p>
            : <ul className="rn-lines">
                {addonLines.map(([addonId, quantity]) => {
                  const addon = service.addons.find((entry) => entry.addon_id === addonId);
                  return <li key={addonId} className="rn-line">
                    <span>{addon?.name_ar ?? addonId}</span>
                    <span aria-label="الكمية">× {quantity}</span>
                  </li>;
                })}
              </ul>}
        </div>
        <div className="rn-review-section">
          <h3>الإجابات</h3>
          {service.questions.length === 0
            ? <p className="rn-note">لا أسئلة.</p>
            : <ul className="rn-lines">
                {service.questions.map((question) => {
                  const display = answerDisplay(question, answers[question.question_id]);
                  return display === null ? null : (
                    <li key={question.question_id} className="rn-line">
                      <span className="rn-line-label">{question.label_ar}</span>
                      <span>{display}</span>
                    </li>
                  );
                })}
              </ul>}
        </div>
        <div className="rn-review-section">
          <h3>الشروط والأحكام</h3>
          {terms
            ? <label className="rn-terms-check">
                <input
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(event) => setTermsAccepted(event.target.checked)}
                />
                <span>أوافق على <a href="/rentals/terms" target="_blank" rel="noopener noreferrer">الشروط والأحكام</a> الخاصة بتأجير المرافق.</span>
              </label>
            : <p className="rn-wiz-error" role="alert">لا توجد شروط وأحكام منشورة حاليًا. حاول لاحقًا.</p>}
        </div>
        {error && <p className="rn-wiz-error" role="alert">{error}</p>}
      </section>
      <div className="rn-wiz-footer">
        <span className="rn-wiz-spacer" />
        {steps.indexOf(step) > 0 && <button type="button" className="button" onClick={() => setStep(steps[steps.indexOf(step) - 1])}>السابق</button>}
        <button type="button" className="button button-primary" disabled={!canSubmit} onClick={() => void submit()}>
          {busy ? "جارٍ الإرسال…" : "إرسال الطلب"}
        </button>
      </div>
    </>}
  </article>;
}
