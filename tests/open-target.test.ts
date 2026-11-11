import test from "node:test";
import assert from "node:assert/strict";
import { openRedirectTarget } from "../lib/rentals";

const UUID_1 = "11111111-1111-4111-8111-111111111111";
const UUID_2 = "22222222-2222-4222-8222-222222222222";

test("openRedirectTarget resolves a single allow-listed to param", () => {
  assert.equal(
    openRedirectTarget(new URLSearchParams(`to=%2Frentals%2Fservice%2F${UUID_1}`)),
    `/rentals/service/${UUID_1}`,
  );
  assert.equal(
    openRedirectTarget(new URLSearchParams(`to=%2Frentals%2Fcategory%2F${UUID_2}`)),
    `/rentals/category/${UUID_2}`,
  );
  // Extra non-`to` params (tracking etc.) do not disqualify the target.
  assert.equal(
    openRedirectTarget(new URLSearchParams(`to=%2Frentals%2Fservice%2F${UUID_1}&utm_source=whatsapp`)),
    `/rentals/service/${UUID_1}`,
  );
});

test("openRedirectTarget treats a crafted or repeated to as absent", () => {
  assert.equal(openRedirectTarget(new URLSearchParams("to=%2F%2Fevil.com")), null);
  assert.equal(openRedirectTarget(new URLSearchParams("to=https%3A%2F%2Fevil.com%2Frentals%2Fservice%2F" + UUID_1)), null);
  assert.equal(openRedirectTarget(new URLSearchParams("to=%252F%252Fevil.com")), null);
  assert.equal(openRedirectTarget(new URLSearchParams(`to=${encodeURIComponent(`/rentals/service/${UUID_1}/book`)}`)), null);
  assert.equal(openRedirectTarget(new URLSearchParams(`to=${encodeURIComponent(`/rentals/service/${UUID_1}/`)}`)), null);
  assert.equal(openRedirectTarget(new URLSearchParams(`to=${encodeURIComponent(`/rentals/service/${UUID_1}?x=1`)}`)), null);
  assert.equal(openRedirectTarget(new URLSearchParams("to=%2Frentals%2Fservice%2Fabc")), null);
  assert.equal(openRedirectTarget(new URLSearchParams("to=%2Fmy-rentals")), null);
  assert.equal(openRedirectTarget(new URLSearchParams("to=%2Fcheckout%2Ftickets%2Fpay")), null);
  assert.equal(openRedirectTarget(new URLSearchParams("to=%2Frentals")), null);
  assert.equal(openRedirectTarget(new URLSearchParams("")), null);
  // Exactly one `to` param may be present: two (even when one is valid) mean absent.
  assert.equal(
    openRedirectTarget(new URLSearchParams(`to=%2Frentals%2Fservice%2F${UUID_1}&to=%2Frentals%2Fservice%2F${UUID_2}`)),
    null,
  );
  assert.equal(
    openRedirectTarget(new URLSearchParams(`to=%2Frentals%2Fservice%2F${UUID_1}&to=%2F%2Fevil.com`)),
    null,
  );
});
