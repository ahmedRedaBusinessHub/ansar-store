"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import type { RentalSlotDay } from "@/lib/rentals";
import "../rentals.css";

/** Layout B (spec 2026-11-05 §6.3): start date + 1/3/5/7-day view + prev/next; days stacked, chips multi-select across days. */
const DAY_VIEWS = [1, 3, 5, 7] as const;
const RIYADH_OFFSET_MS = 3 * 60 * 60 * 1000; // Saudi Time is UTC+3 year-round — same as the API's day boundaries.
const DAY_LABEL_FORMAT = new Intl.DateTimeFormat("ar-SA-u-ca-gregory", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});
const MONEY = new Intl.NumberFormat("ar-SA", { maximumFractionDigits: 2 });

export type SlotPickerProps = {
  serviceId: string;
  /** Selected slot ids across all loaded days. */
  value: string[];
  onChange: (slotIds: string[]) => void;
  onNext: () => void;
  /** Bump to refetch (e.g. SLOT_UNAVAILABLE sent the user back to this step). */
  reloadKey?: number;
};

function riyadhToday(): string {
  return new Date(Date.now() + RIYADH_OFFSET_MS).toISOString().slice(0, 10);
}

function shiftDay(date: string, days: number): string {
  const shifted = new Date(`${date}T00:00:00Z`);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}

function formatPrice(price: string): string {
  const value = Number(price);
  if (!Number.isFinite(value) || value <= 0) return "مجاني";
  return `${MONEY.format(value)} ر.س`;
}

function slotCountLabel(count: number): string {
  if (count === 0) return "لم تختر أي موعد بعد";
  if (count === 1) return "موعد واحد مختار";
  if (count === 2) return "موعدان مختاران";
  if (count <= 10) return `${count} مواعيد مختارة`;
  return `${count} موعدًا مختارًا`;
}

/** Loads GET /api/rentals/services/{id}/slots and manages the slot selection. Display prices only — the server prices the booking. */
export default function SlotPicker({ serviceId, value, onChange, onNext, reloadKey = 0 }: SlotPickerProps) {
  const [today] = useState(riyadhToday);
  const [from, setFrom] = useState(today);
  const [days, setDays] = useState<number>(3);
  const [daysList, setDaysList] = useState<RentalSlotDay[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [retries, setRetries] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const query = new URLSearchParams({ days: String(days), from });
        const response = await fetch(`/api/rentals/services/${serviceId}/slots?${query.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) {
          setDaysList(null);
          setError(response.status === 404 ? "هذه الخدمة غير متاحة الآن." : "تعذّر تحميل المواعيد. حاول مجددًا.");
          return;
        }
        const body = (await response.json()) as { days?: RentalSlotDay[] };
        setDaysList(Array.isArray(body.days) ? body.days : []);
      } catch (cause) {
        if ((cause as { name?: string } | null)?.name === "AbortError") return;
        setDaysList(null);
        setError("تعذّر الاتصال. تحقق من الإنترنت وحاول مجددًا.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [serviceId, from, days, reloadKey, retries]);

  const selected = useMemo(() => new Set(value), [value]);
  const priceById = useMemo(() => {
    const byId = new Map<string, string>();
    for (const day of daysList ?? []) {
      for (const slot of day.slots) byId.set(slot.id, slot.price);
    }
    return byId;
  }, [daysList]);

  const subtotal = value.reduce((sum, id) => {
    const price = Number(priceById.get(id));
    return Number.isFinite(price) ? sum + price : sum;
  }, 0);

  const toggle = (id: string) =>
    onChange(selected.has(id) ? value.filter((other) => other !== id) : [...value, id]);

  const hasDays = (daysList ?? []).length > 0;
  const emptyWindow = !loading && !error && hasDays && (daysList ?? []).every((day) => day.slots.length === 0);

  return (
    <section className="rn-wiz-slots" aria-label="اختيار المواعيد">
      <div className="rn-wiz-toolbar">
        <input
          type="date"
          value={from}
          min={today}
          aria-label="تاريخ البداية"
          onChange={(event) => {
            if (event.target.value) setFrom(event.target.value);
          }}
        />
        <div className="rn-wiz-range rn-chips" role="group" aria-label="عدد أيام العرض">
          {DAY_VIEWS.map((count) => (
            <button
              key={count}
              type="button"
              className={days === count ? "rn-chip rn-chip-active" : "rn-chip"}
              aria-pressed={days === count}
              onClick={() => setDays(count)}
            >
              {count}
            </button>
          ))}
        </div>
        <div className="rn-wiz-nav">
          <button type="button" aria-label="الفترة السابقة" disabled={from <= today} onClick={() => setFrom(shiftDay(from, -days))}>
            <ChevronRight size={18} />
          </button>
          <button type="button" aria-label="الفترة التالية" onClick={() => setFrom(shiftDay(from, days))}>
            <ChevronLeft size={18} />
          </button>
        </div>
      </div>

      {error && (
        <p className="rn-wiz-error" role="alert">
          {error}{" "}
          <button type="button" className="rn-wiz-retry" onClick={() => setRetries((count) => count + 1)}>
            <RotateCcw size={14} /> إعادة المحاولة
          </button>
        </p>
      )}
      {loading && <p className="rn-wiz-note">جارٍ تحميل المواعيد…</p>}
      {!loading && !error && (daysList ?? []).map((day) => (
        <section key={day.date} className="rn-slot-day">
          <h3>{DAY_LABEL_FORMAT.format(new Date(`${day.date}T00:00:00Z`))}</h3>
          <div className="rn-slot-list">
            {day.slots.map((slot) => (
              <button
                key={slot.id}
                type="button"
                className="rn-slot-chip"
                aria-pressed={selected.has(slot.id)}
                disabled={!slot.available}
                onClick={() => toggle(slot.id)}
              >
                <span dir="ltr">{slot.start_time}–{slot.end_time}</span>
                <span className="rn-slot-price">{formatPrice(slot.price)}</span>
              </button>
            ))}
            {day.slots.length === 0 && <p className="rn-wiz-note">لا توجد مواعيد هذا اليوم.</p>}
          </div>
        </section>
      ))}
      {emptyWindow && <p className="rn-wiz-note">لا توجد مواعيد متاحة في هذه الفترة. جرّب تاريخًا آخر.</p>}

      <div className="rn-wiz-footer">
        <span>{slotCountLabel(value.length)}</span>
        {value.length > 0 && (
          <span className="rn-wiz-subtotal">
            الإجمالي: {subtotal > 0 ? `${MONEY.format(subtotal)} ر.س` : "مجاني"}
          </span>
        )}
        <span className="rn-wiz-spacer" />
        <button type="button" className="button button-primary" disabled={value.length === 0} onClick={onNext}>
          التالي
        </button>
      </div>
    </section>
  );
}
