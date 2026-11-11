import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { fetchRentalsEnabled } from "@/lib/rental-data";
import "@/components/rentals.css";

/** Flag gate for the whole rentals section: when `rentals_enabled` is off every rental page 404s (never 500s). */
export default async function RentalsLayout({ children }: { children: ReactNode }) {
  if (!(await fetchRentalsEnabled())) notFound();
  return children;
}
