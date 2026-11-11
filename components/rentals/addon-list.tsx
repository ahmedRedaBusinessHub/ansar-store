"use client";

import { Minus, Plus } from "lucide-react";
import { freeAllowance, type RentalServiceAddon } from "@/lib/rentals";
import "../rentals.css";

const MAX_QUANTITY = 999;
const MONEY = new Intl.NumberFormat("ar-SA", { maximumFractionDigits: 2 });

export type AddonListProps = {
  addons: RentalServiceAddon[];
  /** Selected slots so far — drives the PER_SLOT free allowance display. */
  slotCount: number;
  mode: "direct" | "quote";
  /** Quantities keyed by addon_id; missing key = 0. */
  value: Record<string, number>;
  onChange: (addons: Record<string, number>) => void;
};

/** Add-on quantities with free-allowance display. In quote mode prices and totals are hidden. */
export default function AddonList({ addons, slotCount, mode, value, onChange }: AddonListProps) {
  const setQuantity = (addonId: string, quantity: number) => {
    const clamped = Math.min(MAX_QUANTITY, Math.max(0, Math.trunc(quantity)));
    const next = { ...value };
    if (clamped === 0) delete next[addonId];
    else next[addonId] = clamped;
    onChange(next);
  };

  return (
    <div className="rn-addon-list">
      {addons.map((addon) => {
        const quantity = value[addon.addon_id] ?? 0;
        const freeQty = freeAllowance(addon.free_quantity, addon.free_scope, slotCount);
        const price = Number(addon.unit_price);
        const showPrices = mode === "direct";
        const priceLine = !showPrices
          ? null
          : !Number.isFinite(price) || price <= 0
            ? "مجاني"
            : freeQty > 0
              ? `${freeQty} مجانًا · ثم ${MONEY.format(price)} ر.س / ${addon.unit_ar}`
              : `${MONEY.format(price)} ر.س / ${addon.unit_ar}`;
        const chargeable = Math.max(0, quantity - freeQty);
        const lineTotal = Number.isFinite(price) ? chargeable * price : 0;

        return (
          <article key={addon.addon_id} className="rn-addon">
            {addon.image_url
              ? <img src={addon.image_url} alt={addon.name_ar} loading="lazy" />
              : <div className="rn-addon-fallback" aria-hidden="true" />}
            <div className="rn-addon-body">
              <h3>{addon.name_ar}</h3>
              <span className="rn-addon-unit">{addon.unit_ar}</span>
              {priceLine && <span className="rn-addon-line">{priceLine}</span>}
              {showPrices && quantity > 0 && (
                <span className="rn-addon-total">
                  {lineTotal > 0 ? `${MONEY.format(lineTotal)} ر.س` : "مجاني"}
                </span>
              )}
            </div>
            <div className="rn-stepper">
              <button
                type="button"
                aria-label={`إنقاص كمية ${addon.name_ar}`}
                disabled={quantity === 0}
                onClick={() => setQuantity(addon.addon_id, quantity - 1)}
              >
                <Minus size={16} />
              </button>
              <output aria-label={`الكمية المختارة من ${addon.name_ar}`}>{quantity}</output>
              <button
                type="button"
                aria-label={`زيادة كمية ${addon.name_ar}`}
                disabled={quantity === MAX_QUANTITY}
                onClick={() => setQuantity(addon.addon_id, quantity + 1)}
              >
                <Plus size={16} />
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
