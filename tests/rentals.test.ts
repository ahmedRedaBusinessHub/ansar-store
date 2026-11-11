import test from "node:test";
import assert from "node:assert/strict";
import {
  isRentalOpenTarget,
  rentalServicePath,
  rentalOpenUrl,
  rentalErrorMessage,
  nextAfterCreate,
  rentalDraftKey,
  parseRentalDraft,
  freeAllowance,
  rentalStatusLabel,
  quoteStatusLabel,
  answerPayload,
  validateAnswers,
  type RentalDraft,
  type RentalLinkedQuestion,
} from "../lib/rentals";

const UUID_1 = "11111111-1111-4111-8111-111111111111";
const UUID_2 = "22222222-2222-4222-8222-222222222222";

test("isRentalOpenTarget accepts only service/category UUID paths", () => {
  assert.equal(isRentalOpenTarget(`/rentals/service/${UUID_1}`), true);
  assert.equal(isRentalOpenTarget(`/rentals/category/${UUID_2}`), true);

  assert.equal(isRentalOpenTarget(null), false);
  assert.equal(isRentalOpenTarget(""), false);
  assert.equal(isRentalOpenTarget("//evil.com"), false);
  assert.equal(isRentalOpenTarget(`https://evil.com/rentals/service/${UUID_1}`), false);
  assert.equal(isRentalOpenTarget("%2F%2Fevil.com"), false);
  assert.equal(isRentalOpenTarget(`/rentals/service/${UUID_1}/book`), false);
  assert.equal(isRentalOpenTarget(`/rentals/service/${UUID_1}/`), false);
  assert.equal(isRentalOpenTarget(`/rentals/service/${UUID_1}?x=1`), false);
  assert.equal(isRentalOpenTarget("/rentals/service/abc"), false);
  assert.equal(isRentalOpenTarget("/my-rentals"), false);
  assert.equal(isRentalOpenTarget("/checkout/tickets/pay"), false);
  assert.equal(isRentalOpenTarget("/rentals"), false);
});

test("rentalOpenUrl encodes the target", () => {
  assert.equal(
    rentalOpenUrl(UUID_1),
    `https://store.alansar.sa/open?to=%2Frentals%2Fservice%2F${UUID_1}`,
  );
  assert.equal(rentalServicePath(UUID_1), `/rentals/service/${UUID_1}`);
});

test("rentalErrorMessage maps slot codes back to the slot step", () => {
  assert.deepEqual(rentalErrorMessage("SLOT_UNAVAILABLE"), {
    message: "أحد المواعيد التي اخترتها لم يعد متاحًا. اختر موعدًا آخر.",
    backToSlots: true,
  });
  assert.deepEqual(rentalErrorMessage("SLOT_IN_PAST"), {
    message: "انتهى وقت أحد المواعيد المختارة.",
    backToSlots: true,
  });
  assert.deepEqual(rentalErrorMessage("ENTITY_NOT_AWAITING_PAYMENT"), {
    message: "انتهت مهلة الحجز أو تم دفعه. ابدأ من جديد.",
    backToSlots: true,
  });
  assert.deepEqual(rentalErrorMessage("TERMS_OUTDATED"), {
    message: "تم تحديث الشروط والأحكام. راجعها ووافق عليها مجددًا.",
    backToSlots: false,
  });
  assert.deepEqual(rentalErrorMessage("TERMS_VERSION_CONFLICT"), {
    message: "تم تحديث الشروط والأحكام. راجعها ووافق عليها مجددًا.",
    backToSlots: false,
  });
  assert.deepEqual(rentalErrorMessage("INSUFFICIENT_POINTS"), {
    message: "رصيد نقاطك غير كافٍ.",
    backToSlots: false,
  });
  assert.deepEqual(rentalErrorMessage("ANSWERS_INVALID"), {
    message: "راجع إجابات الأسئلة المطلوبة.",
    backToSlots: false,
  });
  assert.deepEqual(rentalErrorMessage("ADDON_NOT_AVAILABLE"), {
    message: "إحدى الإضافات لم تعد متاحة.",
    backToSlots: false,
  });
  assert.deepEqual(rentalErrorMessage("TOTAL_EXCEEDS_LIMIT"), {
    message: "إجمالي الحجز يتجاوز الحد المسموح.",
    backToSlots: false,
  });
  assert.deepEqual(rentalErrorMessage("RATE_LIMIT_EXCEEDED"), {
    message: "محاولات كثيرة، حاول بعد قليل.",
    backToSlots: false,
  });
  assert.deepEqual(rentalErrorMessage("rate_limited"), {
    message: "محاولات كثيرة، حاول بعد قليل.",
    backToSlots: false,
  });
  assert.deepEqual(rentalErrorMessage("NOT_FOUND"), {
    message: "هذه الخدمة غير متاحة الآن.",
    backToSlots: false,
  });
  assert.deepEqual(rentalErrorMessage("UNKNOWN_CODE"), {
    message: "تعذّر إتمام الطلب الآن. حاول مجددًا.",
    backToSlots: false,
  });
  assert.deepEqual(rentalErrorMessage(null), {
    message: "تعذّر إتمام الطلب الآن. حاول مجددًا.",
    backToSlots: false,
  });
});

test("nextAfterCreate skips payment for free bookings", () => {
  assert.equal(
    nextAfterCreate({
      id: UUID_1,
      status: "PENDING_PAYMENT",
      total: "0.00",
      holdExpiresAt: null,
      requiresPayment: false,
    }),
    `/my-rentals/bookings/${UUID_1}`,
  );

  assert.equal(
    nextAfterCreate({
      id: UUID_1,
      status: "PENDING_PAYMENT",
      total: "150.00",
      holdExpiresAt: "2026-11-08T10:00:00.000Z",
      requiresPayment: true,
    }),
    `/checkout/tickets/pay?rental=${UUID_1}&expires=2026-11-08T10%3A00%3A00.000Z`,
  );

  assert.equal(
    nextAfterCreate({
      id: UUID_1,
      status: "PENDING_PAYMENT",
      total: "150.00",
      holdExpiresAt: null,
      requiresPayment: true,
    }),
    `/checkout/tickets/pay?rental=${UUID_1}`,
  );
});

test("parseRentalDraft round-trips and rejects junk", () => {
  const draft: RentalDraft = {
    slotIds: [UUID_1, UUID_2],
    addons: { [UUID_1]: 2 },
    answers: { q1: "test", q2: true, q3: 42 },
    step: "review",
  };

  assert.equal(rentalDraftKey(UUID_1), `ansar-store:rental-draft:${UUID_1}`);
  assert.deepEqual(parseRentalDraft(JSON.stringify(draft)), draft);

  assert.equal(parseRentalDraft("{"), null);
  assert.equal(parseRentalDraft("[]"), null);
  assert.equal(parseRentalDraft(JSON.stringify({ slotIds: "x" })), null);
  assert.equal(parseRentalDraft(null), null);
  assert.equal(parseRentalDraft(""), null);
});

test("freeAllowance calculates allowance correctly", () => {
  assert.equal(freeAllowance(2, "PER_SLOT", 3), 6);
  assert.equal(freeAllowance(2, "PER_BOOKING", 3), 2);
  assert.equal(freeAllowance(0, "PER_SLOT", 3), 0);
  assert.equal(freeAllowance(2, "PER_SLOT", 0), 0);
});

test("rentalStatusLabel and quoteStatusLabel return Arabic strings", () => {
  assert.equal(rentalStatusLabel("PENDING_PAYMENT"), "في انتظار الدفع");
  assert.equal(rentalStatusLabel("PAID"), "مؤكد");
  assert.equal(rentalStatusLabel("CONTACTED"), "تم التواصل");
  assert.equal(rentalStatusLabel("COMPLETED"), "مكتمل");
  assert.equal(rentalStatusLabel("CANCELLED"), "ملغي");

  assert.equal(quoteStatusLabel("NEW"), "جديد");
  assert.equal(quoteStatusLabel("IN_CONTACT"), "قيد التواصل");
  assert.equal(quoteStatusLabel("OFFER_SENT"), "تم إرسال العرض");
  assert.equal(quoteStatusLabel("CONFIRMED"), "مؤكد");
  assert.equal(quoteStatusLabel("COMPLETED"), "مكتمل");
  assert.equal(quoteStatusLabel("REJECTED"), "مرفوض");
  assert.equal(quoteStatusLabel("CANCELLED_BY_CUSTOMER"), "ملغي من العميل");
});

// ---------------------------------------------------------------------------
// Task 6 — booking wizard building blocks: validateAnswers / answerPayload.
// Value shapes mirror apps/web-api/lib/rentals/questions.ts (the server is
// authoritative and answers with ANSWERS_INVALID for anything else).
// ---------------------------------------------------------------------------

function makeQuestion(
  overrides: Partial<RentalLinkedQuestion> & Pick<RentalLinkedQuestion, "question_id" | "type">,
): RentalLinkedQuestion {
  return { label_ar: "سؤال", config: {}, is_required: false, ...overrides };
}

test("validateAnswers flags a missing required SHORT_TEXT", () => {
  const q = makeQuestion({ question_id: "q-short", type: "SHORT_TEXT", is_required: true, config: { max_length: 100 } });
  assert.deepEqual(validateAnswers([q], {}), { "q-short": "هذا الحقل مطلوب." });
  assert.deepEqual(validateAnswers([q], { "q-short": "" }), { "q-short": "هذا الحقل مطلوب." });
  assert.deepEqual(validateAnswers([q], { "q-short": "   " }), { "q-short": "هذا الحقل مطلوب." });
  assert.deepEqual(validateAnswers([q], { "q-short": "مناسب" }), {});
});

test("validateAnswers flags a NUMBER outside min/max", () => {
  const q = makeQuestion({ question_id: "q-number", type: "NUMBER", is_required: true, config: { min: 1, max: 10 } });
  assert.deepEqual(validateAnswers([q], { "q-number": 0 }), { "q-number": "أدخل قيمة بين 1 و 10." });
  assert.deepEqual(validateAnswers([q], { "q-number": 11 }), { "q-number": "أدخل قيمة بين 1 و 10." });
  assert.deepEqual(validateAnswers([q], { "q-number": 5 }), {});
  assert.deepEqual(validateAnswers([q], { "q-number": "7" }), {});
  assert.deepEqual(validateAnswers([q], { "q-number": 2.5 }), { "q-number": "أدخل رقمًا صحيحًا." });
  assert.deepEqual(validateAnswers([q], { "q-number": "" }), { "q-number": "هذا الحقل مطلوب." });

  const minOnly = makeQuestion({ question_id: "q-min", type: "NUMBER", config: { min: 3 } });
  assert.deepEqual(validateAnswers([minOnly], { "q-min": 2 }), { "q-min": "أدخل قيمة 3 أو أكثر." });

  const maxOnly = makeQuestion({ question_id: "q-max", type: "NUMBER", config: { max: 8 } });
  assert.deepEqual(validateAnswers([maxOnly], { "q-max": 9 }), { "q-max": "أدخل قيمة 8 أو أقل." });
});

test("validateAnswers flags an unknown MULTI_CHOICE option", () => {
  const q = makeQuestion({
    question_id: "q-multi",
    type: "MULTI_CHOICE",
    is_required: true,
    config: { options: [{ id: "opt-1", label_ar: "أ" }, { id: "opt-2", label_ar: "ب" }] },
  });
  assert.deepEqual(validateAnswers([q], { "q-multi": ["opt-1", "nope"] }), { "q-multi": "أحد الخيارات المختارة غير متاح." });
  assert.deepEqual(validateAnswers([q], { "q-multi": ["opt-1"] }), {});
  assert.deepEqual(validateAnswers([q], { "q-multi": [] }), { "q-multi": "هذا الحقل مطلوب." });

  const single = makeQuestion({
    question_id: "q-single",
    type: "SINGLE_CHOICE",
    config: { options: [{ id: "opt-1", label_ar: "أ" }] },
  });
  assert.deepEqual(validateAnswers([single], { "q-single": "nope" }), { "q-single": "أحد الخيارات المختارة غير متاح." });
  assert.deepEqual(validateAnswers([single], { "q-single": "opt-1" }), {});
});

test("validateAnswers accepts an optional empty field", () => {
  const qShort = makeQuestion({ question_id: "q-short", type: "SHORT_TEXT" });
  const qNumber = makeQuestion({ question_id: "q-number", type: "NUMBER" });
  const qDate = makeQuestion({ question_id: "q-date", type: "DATE_TIME", config: { include_time: false } });
  assert.deepEqual(validateAnswers([qShort, qNumber, qDate], {}), {});
  assert.deepEqual(validateAnswers([qShort, qNumber, qDate], { "q-short": "", "q-number": "", "q-date": "" }), {});
});

test("validateAnswers keeps a false answer for a required YES_NO", () => {
  const q = makeQuestion({ question_id: "q-yesno", type: "YES_NO", is_required: true });
  assert.deepEqual(validateAnswers([q], { "q-yesno": false }), {});
  assert.deepEqual(validateAnswers([q], {}), { "q-yesno": "هذا الحقل مطلوب." });
});

test("validateAnswers checks DATE_TIME shapes per config", () => {
  const dateOnly = makeQuestion({ question_id: "q-date", type: "DATE_TIME", config: { include_time: false } });
  assert.deepEqual(validateAnswers([dateOnly], { "q-date": "2026-11-08" }), {});
  assert.deepEqual(validateAnswers([dateOnly], { "q-date": "2026-11-08T10:30" }), { "q-date": "أدخل تاريخًا صحيحًا." });
  assert.deepEqual(validateAnswers([dateOnly], { "q-date": "2026-13-45" }), { "q-date": "أدخل تاريخًا صحيحًا." });

  const withTime = makeQuestion({ question_id: "q-dt", type: "DATE_TIME", config: { include_time: true } });
  assert.deepEqual(validateAnswers([withTime], { "q-dt": "2026-11-08T10:30" }), {});
  assert.deepEqual(validateAnswers([withTime], { "q-dt": "2026-11-08T10:30:00+03:00" }), {});
  assert.deepEqual(validateAnswers([withTime], { "q-dt": "2026-11-08" }), { "q-dt": "أدخل التاريخ والوقت." });
});

test("validateAnswers flags text over maxLength", () => {
  const q = makeQuestion({ question_id: "q-short", type: "SHORT_TEXT", config: { max_length: 5 } });
  assert.deepEqual(validateAnswers([q], { "q-short": "123456" }), { "q-short": "الحد الأقصى 5 حرف." });

  const long = makeQuestion({ question_id: "q-long", type: "LONG_TEXT" });
  assert.deepEqual(validateAnswers([long], { "q-long": "ا".repeat(2001) }), { "q-long": "الحد الأقصى 2000 حرف." });
  assert.deepEqual(validateAnswers([long], { "q-long": "ا".repeat(2000) }), {});
});

test("answerPayload omits empty optionals and keeps YES_NO false", () => {
  const qShort = makeQuestion({ question_id: "q-short", type: "SHORT_TEXT" });
  const qNumber = makeQuestion({ question_id: "q-number", type: "NUMBER" });
  const qYes = makeQuestion({ question_id: "q-yes", type: "YES_NO" });
  assert.deepEqual(
    answerPayload([qShort, qNumber, qYes], { "q-short": "  ", "q-number": "", "q-yes": false, ghost: "x" }),
    { "q-yes": false },
  );
});

test("answerPayload coerces values to the server's accepted shapes", () => {
  const qNumber = makeQuestion({ question_id: "q-number", type: "NUMBER" });
  const qShort = makeQuestion({ question_id: "q-short", type: "SHORT_TEXT" });
  const qMulti = makeQuestion({
    question_id: "q-multi",
    type: "MULTI_CHOICE",
    config: { options: [{ id: "opt-1", label_ar: "أ" }] },
  });
  const qDate = makeQuestion({ question_id: "q-date", type: "DATE_TIME", config: { include_time: false } });
  const qDateTime = makeQuestion({ question_id: "q-dt", type: "DATE_TIME", config: { include_time: true } });

  assert.deepEqual(
    answerPayload(
      [qNumber, qShort, qMulti, qDate, qDateTime],
      {
        "q-number": "4",
        "q-short": " نص ",
        "q-multi": ["opt-1"],
        "q-date": "2026-11-08",
        "q-dt": "2026-11-08T10:30",
      },
    ),
    {
      "q-number": 4,
      "q-short": "نص",
      "q-multi": ["opt-1"],
      "q-date": "2026-11-08",
      // questions.ts requires an offset when include_time is true:
      // ^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$
      // datetime-local gives wall-clock time, so the payload stamps Riyadh (+03:00).
      "q-dt": "2026-11-08T10:30:00+03:00",
    },
  );
});
