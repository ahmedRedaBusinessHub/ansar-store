import test from "node:test";
import assert from "node:assert/strict";
import { rentalSitemapEntries, type RentalCategory, type RentalServiceListItem } from "../lib/rentals";

const UUID_CAT = "11111111-1111-4111-8111-111111111111";
const UUID_SVC = "22222222-2222-4222-8222-222222222222";
const UUID_BRANCH = "33333333-3333-4333-8333-333333333333";
const NOW = new Date("2026-11-08T10:00:00.000Z");

const category: RentalCategory = { id: UUID_CAT, name_ar: "ملاعب", image_url: "https://api.alansar.sa/uploads/cat.png" };
const service: RentalServiceListItem = {
  id: UUID_SVC,
  mode: "DIRECT",
  name_ar: "ملعب كرة القدم",
  cover: { url: "https://api.alansar.sa/uploads/pitch.png" },
  branch: { id: UUID_BRANCH, name_ar: "فرع المدينة" },
};

test("rentalSitemapEntries lists the hub, each category and each service on the production origin", () => {
  const entries = rentalSitemapEntries([category], [service], NOW);
  assert.deepEqual(entries.map((entry) => entry.url), [
    "https://store.alansar.sa/rentals",
    `https://store.alansar.sa/rentals/category/${UUID_CAT}`,
    `https://store.alansar.sa/rentals/service/${UUID_SVC}`,
  ]);
  for (const entry of entries) {
    assert.equal(entry.lastModified, NOW);
  }
});

test("rentalSitemapEntries skips entries whose id is not a UUID", () => {
  const entries = rentalSitemapEntries(
    [{ ...category, id: "not-a-uuid" }],
    [{ ...service, id: "../../checkout" }],
    NOW,
  );
  assert.deepEqual(entries.map((entry) => entry.url), ["https://store.alansar.sa/rentals"]);
});

test("rentalSitemapEntries works with empty catalogue", () => {
  const entries = rentalSitemapEntries([], [], NOW);
  assert.deepEqual(entries.map((entry) => entry.url), ["https://store.alansar.sa/rentals"]);
});
