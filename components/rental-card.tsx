import { MapPin } from "lucide-react";
import { rentalServicePath, type RentalServiceListItem } from "@/lib/rentals";

function modeLabel(mode: RentalServiceListItem["mode"]): string {
  return mode === "QUOTE" ? "عرض سعر" : "حجز مباشر";
}

/** Service card for the rentals listings (category page and related grids). */
export function RentalCard({ service }: { service: RentalServiceListItem }) {
  return <a className="rn-card" href={rentalServicePath(service.id)}>
    {service.cover
      ? <img src={service.cover.url} alt="" loading="lazy" />
      : <span className="rn-card-fallback" aria-hidden="true" />}
    <div className="rn-card-body">
      <h2>{service.name_ar}</h2>
      <p className="rn-card-meta"><MapPin /> {service.branch.name_ar}</p>
      <span className="rn-badge">{modeLabel(service.mode)}</span>
    </div>
  </a>;
}
