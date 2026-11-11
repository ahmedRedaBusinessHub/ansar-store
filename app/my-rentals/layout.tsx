import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { fetchRentalsEnabled } from "@/lib/rental-data";
import "@/components/rentals.css";
import "@/components/rental-account.css";

/** Flag gate for the member rentals area: when `rentals_enabled` is off every my-rentals page 404s (never 500s). */
export default async function MyRentalsLayout({ children }: { children: ReactNode }) {
  if (!(await fetchRentalsEnabled())) notFound();
  return children;
}
