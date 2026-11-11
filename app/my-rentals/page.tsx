import type { Metadata } from "next";
import MyRentalsClient from "./my-rentals-client";
import { readStore } from "@/lib/catalog";
import { STORE_NAME } from "@/lib/product-seo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: `حجوزات المرافق | ${STORE_NAME}`,
  robots: { index: false, follow: false },
};

export default async function Page() {
  return <MyRentalsClient store={await readStore()} />;
}
