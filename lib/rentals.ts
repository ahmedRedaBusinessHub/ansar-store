import type { MetadataRoute } from "next";
import { z } from "zod";
import { SITE_URL } from "./product-seo";

export type RentalServiceMode = "DIRECT" | "QUOTE";

export type RentalQuestionType =
  | "NUMBER"
  | "SINGLE_CHOICE"
  | "MULTI_CHOICE"
  | "SHORT_TEXT"
  | "LONG_TEXT"
  | "YES_NO"
  | "DATE_TIME";

export type RentalSlotStatus = "OPEN" | "BLOCKED";

export type RentalBookingStatus =
  | "PENDING_PAYMENT"
  | "PAID"
  | "CONTACTED"
  | "COMPLETED"
  | "CANCELLED";

export type RentalCancelReason =
  | "HOLD_EXPIRED"
  | "CUSTOMER_REQUEST"
  | "ADMIN"
  | "LATE_PAYMENT"
  | "PROVIDER_REFUND";

export type RentalQuoteStatus =
  | "NEW"
  | "IN_CONTACT"
  | "OFFER_SENT"
  | "CONFIRMED"
  | "COMPLETED"
  | "REJECTED"
  | "CANCELLED_BY_CUSTOMER";

export type RentalActivityType =
  | "CREATED"
  | "STATUS_CHANGED"
  | "ASSIGNED"
  | "NOTE"
  | "MESSAGE"
  | "OFFER_SENT"
  | "PAYMENT_RECEIVED"
  | "REFUNDED"
  | "CANCELLED";

export type RentalFreeScope = "PER_BOOKING" | "PER_SLOT";

export interface RentalCategory {
  id: string;
  name_ar: string;
  name_en?: string;
  image_url: string;
  image_blurhash?: string | null;
  sort_order?: number;
  is_active?: boolean;
}

export interface RentalServiceListItem {
  id: string;
  mode: RentalServiceMode;
  name_ar: string;
  name_en?: string;
  cover: { url: string; blurhash?: string | null } | null;
  branch: { id: string; name_ar: string; name_en?: string };
  category_ids?: string[];
}

export interface RentalServiceAddon {
  addon_id: string;
  name_ar: string;
  name_en?: string;
  unit_ar: string;
  unit_en?: string;
  image_url: string | null;
  unit_price: string;
  free_quantity: number;
  free_scope: RentalFreeScope;
}

export interface RentalLinkedQuestion {
  question_id: string;
  label_ar: string;
  label_en?: string;
  help_ar?: string | null;
  help_en?: string | null;
  type: RentalQuestionType | string;
  config: Record<string, unknown>;
  is_required: boolean;
}

export interface RentalServiceDetail {
  id: string;
  mode: RentalServiceMode;
  name_ar: string;
  name_en?: string;
  description_ar: string;
  description_en?: string;
  allow_cancellation_request: boolean;
  cover?: {
    id?: string;
    url: string;
    blurhash?: string | null;
  } | null;
  images: Array<{
    id?: string;
    url: string;
    blurhash?: string | null;
    sort_order?: number;
  }>;
  branch: {
    id: string;
    name_ar: string;
    name_en?: string;
    address_ar?: string | null;
    address_en?: string | null;
    latitude?: number | null;
    longitude?: number | null;
  };
  categories: RentalCategory[];
  addons: RentalServiceAddon[];
  questions: RentalLinkedQuestion[];
}

export interface RentalSlot {
  id: string;
  service_id?: string;
  date?: string;
  start_time: string;
  end_time: string;
  price: string;
  available: boolean;
}

export interface RentalSlotDay {
  date: string;
  slots: RentalSlot[];
}

export interface RentalTerms {
  id: string;
  version: number;
  content_ar: string;
  content_en?: string;
  published_at: string;
  published_by?: string;
}

export interface RentalBookingInput {
  serviceId?: string;
  service_id?: string;
  slotIds?: string[];
  slot_ids?: string[];
  addons: Array<{ addonId?: string; addon_id?: string; quantity: number }>;
  answers: Record<string, unknown>;
  couponCode?: string;
  coupon_code?: string;
  pointsToSpend?: number;
  points_to_spend?: number;
  termsId?: string;
  terms_id?: string;
  acceptTerms?: boolean;
  accept_terms?: boolean;
}

export interface RentalPricePreview {
  slots: Array<{
    slot_id: string;
    date: string;
    start_time: string;
    end_time: string;
    price: string;
  }>;
  addons: Array<{
    addon_id: string;
    name_ar: string;
    name_en?: string;
    unit_ar: string;
    unit_en?: string;
    quantity: number;
    free_allowance: number;
    chargeable: number;
    unit_price: string;
    line_total: string;
  }>;
  slots_subtotal: string;
  addons_subtotal: string;
  gross_total: string;
  discount: {
    coupon: string;
    points_spent: number;
    points_value: string;
    total: string;
  };
  total: string;
  coupon_valid: boolean;
  coupon_message: string | null;
}

export interface RentalBookingCreated {
  id: string;
  status: string;
  total: string;
  holdExpiresAt: string | null;
  requiresPayment: boolean;
}

export interface MemberRentalListItem {
  kind: "BOOKING" | "QUOTE";
  id: string;
  status: RentalBookingStatus | RentalQuoteStatus | string;
  service: {
    id: string;
    name_ar: string;
    name_en?: string;
    cover?: { url: string; blurhash?: string | null } | null;
  };
  created_at: string;
  first_slot: { date: string; start_time: string } | null;
  total: string | null;
  offer_amount: string | null;
}

export interface MemberBookingSlot {
  slot_id: string;
  date: string;
  start_time: string;
  end_time: string;
  price: string;
}

export interface MemberBookingAddon {
  addon_id: string;
  name_ar: string;
  name_en?: string;
  unit_ar: string;
  unit_en?: string;
  quantity: number;
  free_allowance: number;
  unit_price: string;
  line_total: string;
}

export interface SnapshotAnswer {
  question_id: string;
  label_ar: string;
  label_en?: string;
  type: string;
  value: number | string | boolean | string[];
  display_ar: string;
  display_en?: string;
}

export interface MemberActivityEntry {
  type: RentalActivityType | string;
  body: string | null;
  created_at: string;
  metadata?: unknown;
}

export interface MemberBookingDetail {
  id: string;
  status: RentalBookingStatus | string;
  cancel_reason: RentalCancelReason | string | null;
  hold_expires_at: string | null;
  service: { id: string; name_ar: string; name_en?: string };
  branch: {
    id: string;
    name_ar: string;
    name_en?: string;
    address_ar?: string | null;
    address_en?: string | null;
    latitude?: number | null;
    longitude?: number | null;
  };
  slots: MemberBookingSlot[];
  addons: MemberBookingAddon[];
  answers: SnapshotAnswer[];
  slots_subtotal: string;
  addons_subtotal: string;
  discount_amount: string;
  points_spent: number;
  total: string;
  refunded_amount: string;
  paid_at: string | null;
  cancelled_at: string | null;
  terms_version: number | null;
  payment: { id: string; status: string } | null;
  invoice_ids: string[];
  activity: MemberActivityEntry[];
  cancellation: { allowed: boolean; pending_request_id: string | null };
}

export interface MemberQuoteAddon {
  addon_id: string;
  name_ar: string;
  name_en?: string;
  unit_ar: string;
  unit_en?: string;
  quantity: number;
}

export interface MemberQuoteOffer {
  amount: string;
  event_at: string | null;
  details: string | null;
  expires_at: string | null;
  sent_at: string | null;
}

export interface MemberQuoteDetail {
  id: string;
  status: RentalQuoteStatus | string;
  service: { id: string; name_ar: string; name_en?: string };
  branch: {
    id: string;
    name_ar: string;
    name_en?: string;
    address_ar?: string | null;
    address_en?: string | null;
    latitude?: number | null;
    longitude?: number | null;
  };
  answers: SnapshotAnswer[];
  addons: MemberQuoteAddon[];
  offer: MemberQuoteOffer | null;
  close_reason: string | null;
  created_at: string;
  activity: MemberActivityEntry[];
}

export type RentalDraftStep = "slots" | "addons" | "questions" | "review";

export type RentalDraft = {
  slotIds: string[];
  addons: Record<string, number>;
  answers: Record<string, unknown>;
  step: RentalDraftStep;
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(id: string): boolean {
  return typeof id === "string" && UUID_REGEX.test(id);
}

const RENTAL_OPEN_TARGET_REGEX =
  /^\/rentals\/(service|category)\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isRentalOpenTarget(to: string | null): to is string {
  if (typeof to !== "string") return false;
  return RENTAL_OPEN_TARGET_REGEX.test(to);
}

/**
 * Resolves `/open?to=` for the web: the target survives only when exactly one `to` param is
 * present and it passes the allow-list. Anything else behaves as if `to` were absent.
 */
export function openRedirectTarget(searchParams: URLSearchParams): string | null {
  const values = searchParams.getAll("to");
  if (values.length !== 1) return null;
  const [to] = values;
  return isRentalOpenTarget(to) ? to : null;
}

export function rentalServicePath(id: string): string {
  return `/rentals/service/${id}`;
}

export function rentalOpenUrl(id: string): string {
  return `https://store.alansar.sa/open?to=${encodeURIComponent(rentalServicePath(id))}`;
}

export function rentalErrorMessage(code: string | null | undefined): {
  message: string;
  backToSlots: boolean;
} {
  switch (code) {
    case "SLOT_UNAVAILABLE":
      return {
        message: "أحد المواعيد التي اخترتها لم يعد متاحًا. اختر موعدًا آخر.",
        backToSlots: true,
      };
    case "SLOT_IN_PAST":
      return {
        message: "انتهى وقت أحد المواعيد المختارة.",
        backToSlots: true,
      };
    case "ENTITY_NOT_AWAITING_PAYMENT":
      return {
        message: "انتهت مهلة الحجز أو تم دفعه. ابدأ من جديد.",
        backToSlots: true,
      };
    case "TERMS_OUTDATED":
    case "TERMS_VERSION_CONFLICT":
      return {
        message: "تم تحديث الشروط والأحكام. راجعها ووافق عليها مجددًا.",
        backToSlots: false,
      };
    case "INSUFFICIENT_POINTS":
      return {
        message: "رصيد نقاطك غير كافٍ.",
        backToSlots: false,
      };
    case "ANSWERS_INVALID":
      return {
        message: "راجع إجابات الأسئلة المطلوبة.",
        backToSlots: false,
      };
    case "ADDON_NOT_AVAILABLE":
      return {
        message: "إحدى الإضافات لم تعد متاحة.",
        backToSlots: false,
      };
    case "TOTAL_EXCEEDS_LIMIT":
      return {
        message: "إجمالي الحجز يتجاوز الحد المسموح.",
        backToSlots: false,
      };
    case "RATE_LIMIT_EXCEEDED":
    case "rate_limited":
      return {
        message: "محاولات كثيرة، حاول بعد قليل.",
        backToSlots: false,
      };
    case "NOT_FOUND":
      return {
        message: "هذه الخدمة غير متاحة الآن.",
        backToSlots: false,
      };
    default:
      return {
        message: "تعذّر إتمام الطلب الآن. حاول مجددًا.",
        backToSlots: false,
      };
  }
}

export function nextAfterCreate(created: RentalBookingCreated): string {
  if (created.requiresPayment) {
    const params = new URLSearchParams({ rental: created.id });
    if (created.holdExpiresAt) {
      params.set("expires", created.holdExpiresAt);
    }
    return `/checkout/tickets/pay?${params.toString()}`;
  }
  return `/my-rentals/bookings/${created.id}`;
}

export function rentalDraftKey(serviceId: string): string {
  return `ansar-store:rental-draft:${serviceId}`;
}

const rentalDraftSchema = z.object({
  slotIds: z.array(z.string()),
  addons: z.record(z.string(), z.number()),
  answers: z.record(z.string(), z.unknown()),
  step: z.enum(["slots", "addons", "questions", "review"]),
});

export function parseRentalDraft(raw: string | null): RentalDraft | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw);
    const result = rentalDraftSchema.safeParse(parsed);
    if (!result.success) return null;
    return result.data as RentalDraft;
  } catch {
    return null;
  }
}

export function freeAllowance(
  freeQty: number,
  scope: RentalFreeScope | string,
  slotCount: number,
): number {
  if (freeQty <= 0) return 0;
  const factor = scope === "PER_SLOT" ? Math.max(0, slotCount) : 1;
  return freeQty * factor;
}

// ---------------------------------------------------------------------------
// Linked questions: config accessors + client-side validation/normalisation.
// The accepted value shapes mirror apps/web-api/lib/rentals/questions.ts —
// the server is authoritative and answers ANSWERS_INVALID for anything else.
// ---------------------------------------------------------------------------

/** One choice option of a SINGLE_CHOICE / MULTI_CHOICE question. */
export interface RentalQuestionOption {
  id: string;
  label_ar: string;
  label_en?: string;
}

const DEFAULT_MAX_LENGTHS: Record<string, number> = { SHORT_TEXT: 200, LONG_TEXT: 2000 };

export function questionOptions(question: RentalLinkedQuestion): RentalQuestionOption[] {
  const raw = question.config?.options;
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (option): option is RentalQuestionOption =>
      !!option &&
      typeof option === "object" &&
      typeof (option as RentalQuestionOption).id === "string" &&
      typeof (option as RentalQuestionOption).label_ar === "string",
  );
}

export function questionNumberRange(question: RentalLinkedQuestion): { min?: number; max?: number } {
  const { min, max } = (question.config ?? {}) as { min?: unknown; max?: unknown };
  return {
    min: typeof min === "number" && Number.isFinite(min) ? min : undefined,
    max: typeof max === "number" && Number.isFinite(max) ? max : undefined,
  };
}

export function questionMaxLength(question: RentalLinkedQuestion): number {
  const raw = question.config?.max_length;
  const fallback = DEFAULT_MAX_LENGTHS[question.type] ?? 200;
  return typeof raw === "number" && Number.isInteger(raw) && raw >= 1 ? raw : fallback;
}

export function questionIncludesTime(question: RentalLinkedQuestion): boolean {
  return question.config?.include_time === true;
}

const ANSWER_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/** What <input type="datetime-local"> yields (no offset yet). */
const ANSWER_LOCAL_DATETIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;
/** The offset-bearing shape the v2 API accepts (questions.ts DATE_TIME_RE). */
const ANSWER_OFFSET_DATETIME_RE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

/** Saudi Time is UTC+3 year-round (no DST) — matches web-api lib/rentals/riyadh-time.ts. */
const RIYADH_UTC_OFFSET = "+03:00";

const REQUIRED_ANSWER_MESSAGE = "هذا الحقل مطلوب.";
const NUMBER_INTEGER_MESSAGE = "أدخل رقمًا صحيحًا.";
const UNKNOWN_OPTION_MESSAGE = "أحد الخيارات المختارة غير متاح.";
const DATE_INVALID_MESSAGE = "أدخل تاريخًا صحيحًا.";
const DATE_TIME_INVALID_MESSAGE = "أدخل التاريخ والوقت.";

function isRealDay(date: string): boolean {
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

function isValidDateTimeAnswer(question: RentalLinkedQuestion, raw: string): boolean {
  if (questionIncludesTime(question)) {
    if (ANSWER_LOCAL_DATETIME_RE.test(raw)) return isRealDay(raw.slice(0, 10));
    if (ANSWER_OFFSET_DATETIME_RE.test(raw)) return !Number.isNaN(new Date(raw).getTime());
    return false;
  }
  return ANSWER_DATE_RE.test(raw) && isRealDay(raw);
}

function numberRangeMessage(min: number | undefined, max: number | undefined): string {
  if (min !== undefined && max !== undefined) return `أدخل قيمة بين ${min} و ${max}.`;
  if (min !== undefined) return `أدخل قيمة ${min} أو أكثر.`;
  if (max !== undefined) return `أدخل قيمة ${max} أو أقل.`;
  return NUMBER_INTEGER_MESSAGE;
}

function validateOneAnswer(question: RentalLinkedQuestion, raw: unknown): string | null {
  const requiredMessage = question.is_required ? REQUIRED_ANSWER_MESSAGE : null;

  switch (question.type) {
    case "NUMBER": {
      let value: number | null = null;
      if (typeof raw === "number") value = raw;
      else if (typeof raw === "string" && raw.trim() !== "") value = Number(raw.trim());
      if (value === null) return requiredMessage;
      if (!Number.isFinite(value) || !Number.isInteger(value)) return NUMBER_INTEGER_MESSAGE;
      const { min, max } = questionNumberRange(question);
      if ((min !== undefined && value < min) || (max !== undefined && value > max)) {
        return numberRangeMessage(min, max);
      }
      return null;
    }
    case "SINGLE_CHOICE": {
      if (raw === undefined || raw === null || raw === "") return requiredMessage;
      return questionOptions(question).some((option) => option.id === raw) ? null : UNKNOWN_OPTION_MESSAGE;
    }
    case "MULTI_CHOICE": {
      if (raw === undefined || raw === null || (Array.isArray(raw) && raw.length === 0)) return requiredMessage;
      if (!Array.isArray(raw) || raw.some((id) => typeof id !== "string")) return UNKNOWN_OPTION_MESSAGE;
      const known = new Set(questionOptions(question).map((option) => option.id));
      return raw.every((id) => known.has(id)) ? null : UNKNOWN_OPTION_MESSAGE;
    }
    case "SHORT_TEXT":
    case "LONG_TEXT": {
      if (typeof raw !== "string" || raw.trim() === "") return requiredMessage;
      const max = questionMaxLength(question);
      return raw.trim().length > max ? `الحد الأقصى ${max} حرف.` : null;
    }
    case "YES_NO": {
      // `false` is an answer, not a missing one.
      return typeof raw === "boolean" ? null : requiredMessage;
    }
    case "DATE_TIME": {
      if (typeof raw !== "string" || raw === "") return requiredMessage;
      if (isValidDateTimeAnswer(question, raw)) return null;
      return questionIncludesTime(question) ? DATE_TIME_INVALID_MESSAGE : DATE_INVALID_MESSAGE;
    }
    default:
      return null;
  }
}

/**
 * Client-side gate before preview/create: answers keyed by question id with an
 * Arabic message each; an empty record means valid. Answer keys that match no
 * question are ignored here (the form cannot render an error for a field it
 * does not know) — answerPayload drops them and the server rejects stale keys.
 */
export function validateAnswers(
  questions: RentalLinkedQuestion[],
  answers: Record<string, unknown>,
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const question of questions) {
    const message = validateOneAnswer(question, answers[question.question_id]);
    if (message) errors[question.question_id] = message;
  }
  return errors;
}

/** datetime-local wall-clock time → the offset-bearing shape questions.ts accepts. */
function coerceDateTimeAnswer(raw: string): string | undefined {
  if (ANSWER_OFFSET_DATETIME_RE.test(raw)) return raw;
  if (ANSWER_LOCAL_DATETIME_RE.test(raw)) {
    return raw.length === 16 ? `${raw}:00${RIYADH_UTC_OFFSET}` : `${raw}${RIYADH_UTC_OFFSET}`;
  }
  return undefined;
}

/** Maps a raw form answer to exactly the value shape the v2 API accepts; `undefined` = omit. */
function coerceAnswer(question: RentalLinkedQuestion, raw: unknown): unknown {
  switch (question.type) {
    case "NUMBER": {
      if (typeof raw === "number") return Number.isInteger(raw) ? raw : undefined;
      if (typeof raw !== "string" || raw.trim() === "") return undefined;
      const value = Number(raw.trim());
      return Number.isInteger(value) ? value : undefined;
    }
    case "SINGLE_CHOICE":
      return typeof raw === "string" && raw !== "" ? raw : undefined;
    case "MULTI_CHOICE": {
      if (!Array.isArray(raw)) return undefined;
      const ids = raw.filter((id): id is string => typeof id === "string");
      return ids.length > 0 ? ids : undefined;
    }
    case "SHORT_TEXT":
    case "LONG_TEXT": {
      if (typeof raw !== "string") return undefined;
      const value = raw.trim();
      return value === "" ? undefined : value;
    }
    case "YES_NO":
      return typeof raw === "boolean" ? raw : undefined;
    case "DATE_TIME": {
      if (typeof raw !== "string" || raw === "") return undefined;
      if (questionIncludesTime(question)) return coerceDateTimeAnswer(raw);
      return ANSWER_DATE_RE.test(raw) && isRealDay(raw) ? raw : undefined;
    }
    default:
      return undefined;
  }
}

/**
 * The answers object sent to the preview/create routes: empty optional answers
 * dropped, YES_NO `false` kept, values coerced to the server's shapes.
 */
export function answerPayload(
  questions: RentalLinkedQuestion[],
  answers: Record<string, unknown>,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  for (const question of questions) {
    const value = coerceAnswer(question, answers[question.question_id]);
    if (value !== undefined) payload[question.question_id] = value;
  }
  return payload;
}

export function rentalStatusLabel(status: RentalBookingStatus | string): string {
  switch (status) {
    case "PENDING_PAYMENT":
      return "في انتظار الدفع";
    case "PAID":
      return "مؤكد";
    case "CONTACTED":
      return "تم التواصل";
    case "COMPLETED":
      return "مكتمل";
    case "CANCELLED":
      return "ملغي";
    default:
      return status;
  }
}

export function quoteStatusLabel(status: RentalQuoteStatus | string): string {
  switch (status) {
    case "NEW":
      return "جديد";
    case "IN_CONTACT":
      return "قيد التواصل";
    case "OFFER_SENT":
      return "تم إرسال العرض";
    case "CONFIRMED":
      return "مؤكد";
    case "COMPLETED":
      return "مكتمل";
    case "REJECTED":
      return "مرفوض";
    case "CANCELLED_BY_CUSTOMER":
      return "ملغي من العميل";
    case "CANCELLED":
      return "ملغي";
    default:
      return status;
  }
}

/** Sitemap entries for the rentals section: the hub, then one per category and per service. */
export function rentalSitemapEntries(
  categories: RentalCategory[],
  services: RentalServiceListItem[],
  lastModified: Date = new Date(),
): MetadataRoute.Sitemap {
  const entries: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/rentals`, lastModified, changeFrequency: "daily", priority: 0.8 },
  ];
  for (const category of categories) {
    if (isUuid(category.id)) {
      entries.push({ url: `${SITE_URL}/rentals/category/${category.id}`, lastModified, changeFrequency: "weekly", priority: 0.7 });
    }
  }
  for (const service of services) {
    if (isUuid(service.id)) {
      entries.push({ url: `${SITE_URL}/rentals/service/${service.id}`, lastModified, changeFrequency: "weekly", priority: 0.7 });
    }
  }
  return entries;
}
