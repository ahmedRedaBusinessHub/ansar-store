/** Display helpers shared by the /my-rentals pages (Arabic, Gregorian, like orders/tickets pages). */

export const money = (value: string | number): string =>
  `${new Intl.NumberFormat("ar-SA", { maximumFractionDigits: 2 }).format(Number(value))} ر.س`;

export const dateLabel = (iso: string): string =>
  new Intl.DateTimeFormat("ar-SA-u-ca-gregory", { dateStyle: "medium" }).format(new Date(iso));

export const dateTimeLabel = (iso: string): string =>
  new Intl.DateTimeFormat("ar-SA-u-ca-gregory", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));

export type StatusTone = "ok" | "wait" | "info" | "bad" | "";

export function bookingStatusTone(status: string): StatusTone {
  switch (status) {
    case "PENDING_PAYMENT":
      return "wait";
    case "PAID":
    case "COMPLETED":
      return "ok";
    case "CONTACTED":
      return "info";
    case "CANCELLED":
      return "bad";
    default:
      return "";
  }
}

export function quoteStatusTone(status: string): StatusTone {
  switch (status) {
    case "CONFIRMED":
    case "COMPLETED":
      return "ok";
    case "NEW":
    case "IN_CONTACT":
    case "OFFER_SENT":
      return "info";
    case "REJECTED":
    case "CANCELLED_BY_CUSTOMER":
    case "CANCELLED":
      return "bad";
    default:
      return "";
  }
}
