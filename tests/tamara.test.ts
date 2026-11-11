import test from "node:test";
import assert from "node:assert/strict";
import { isTamaraCheckoutUrl, instalmentEntity } from "../lib/tamara";

const RENTAL = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORDER = "44444444-4444-4444-8444-444444444444";

test("isTamaraCheckoutUrl returns true for valid Tamara checkout URLs", () => {
  assert.equal(isTamaraCheckoutUrl("https://checkout.tamara.co/x"), true);
  assert.equal(isTamaraCheckoutUrl("https://checkout-sandbox.tamara.co/checkout/abc?locale=ar"), true);
});

test("isTamaraCheckoutUrl returns false for invalid, insecure, or untrusted URLs", () => {
  assert.equal(isTamaraCheckoutUrl("http://checkout.tamara.co/x"), false);
  assert.equal(isTamaraCheckoutUrl("https://tamara.co.evil.com/x"), false);
  assert.equal(isTamaraCheckoutUrl("https://eviltamara.co/x"), false);
  assert.equal(isTamaraCheckoutUrl("https://user:pw@checkout.tamara.co/"), false);
  assert.equal(isTamaraCheckoutUrl("javascript:alert(1)"), false);
  assert.equal(isTamaraCheckoutUrl(""), false);
  assert.equal(isTamaraCheckoutUrl(42), false);
  assert.equal(isTamaraCheckoutUrl(null), false);
});

test("instalmentEntity supports rentalBookingId as RENTAL_BOOKING", () => {
  assert.deepEqual(instalmentEntity({ rentalBookingId: RENTAL }), { type: "RENTAL_BOOKING", id: RENTAL });
  assert.equal(instalmentEntity({ rentalBookingId: RENTAL, orderId: ORDER }), null);
  assert.equal(instalmentEntity({ rentalBookingId: "not-a-uuid" }), null);
});
