import test, { mock } from "node:test";
import assert from "node:assert/strict";
import {
  fetchRentalsEnabled,
  fetchRentalCategories,
  fetchRentalServices,
  fetchRentalService,
  fetchRentalTerms,
} from "../lib/rental-data";

process.env.ANSAR_API_BASE_URL = "http://api.test";
process.env.ANSAR_PUBLIC_API_URL = "https://api.alansar.sa";

const UUID_SVC = "11111111-1111-4111-8111-111111111111";
const UUID_CAT = "22222222-2222-4222-8222-222222222222";
const UUID_BRANCH = "33333333-3333-4333-8333-333333333333";

function mockFetch(handler: (path: string, init?: RequestInit) => Response | Promise<Response>) {
  const paths: string[] = [];
  const fetchMock = mock.method(globalThis, "fetch", async (url: string | URL | Request, init?: RequestInit) => {
    const rawUrl = typeof url === "string" ? url : url instanceof URL ? url.toString() : url.url;
    const path = new URL(rawUrl).pathname + new URL(rawUrl).search;
    paths.push(path);
    return handler(path, init);
  });
  return { paths, restore: () => fetchMock.mock.restore() };
}

test("fetchRentalsEnabled returns boolean and handles errors safely", async () => {
  // Case 1: enabled is true
  let api = mockFetch(() => Response.json({ rentals_enabled: true }));
  try {
    const enabled = await fetchRentalsEnabled();
    assert.equal(enabled, true);
    assert.deepEqual(api.paths, ["/api/v2/app-config"]);
  } finally {
    api.restore();
  }

  // Case 2: inside a data envelope
  api = mockFetch(() => Response.json({ data: { rentals_enabled: true } }));
  try {
    const enabled = await fetchRentalsEnabled();
    assert.equal(enabled, true);
  } finally {
    api.restore();
  }

  // Case 3: disabled (false)
  api = mockFetch(() => Response.json({ rentals_enabled: false }));
  try {
    const enabled = await fetchRentalsEnabled();
    assert.equal(enabled, false);
  } finally {
    api.restore();
  }

  // Case 4: throws network error
  api = mockFetch(() => {
    throw new Error("Network failed");
  });
  try {
    const enabled = await fetchRentalsEnabled();
    assert.equal(enabled, false);
  } finally {
    api.restore();
  }
});

test("fetchRentalCategories fetches categories and resolves image URLs", async () => {
  const api = mockFetch(() =>
    Response.json({
      data: [
        {
          id: UUID_CAT,
          name_ar: "ملاعب",
          name_en: "Pitches",
          image_url: "/uploads/cat.png",
          image_blurhash: "L6PZfSjE",
          sort_order: 1,
          is_active: true,
        },
      ],
      meta: null,
    }),
  );
  try {
    const categories = await fetchRentalCategories();
    assert.equal(categories.length, 1);
    assert.equal(categories[0].id, UUID_CAT);
    assert.equal(categories[0].image_url, "https://api.alansar.sa/uploads/cat.png");
    assert.deepEqual(api.paths, ["/api/v2/rentals/categories"]);
  } finally {
    api.restore();
  }
});

test("fetchRentalServices fetches services with optional filters and resolves cover image", async () => {
  const api = mockFetch(() =>
    Response.json({
      data: [
        {
          id: UUID_SVC,
          mode: "DIRECT",
          name_ar: "ملعب كرة القدم الرئيسي",
          name_en: "Main Football Pitch",
          cover: { url: "/uploads/pitch.png", blurhash: "abc" },
          branch: { id: UUID_BRANCH, name_ar: "فرع المدينة", name_en: "Madinah Branch" },
          category_ids: [UUID_CAT],
        },
      ],
      meta: null,
    }),
  );
  try {
    const services = await fetchRentalServices({ categoryId: UUID_CAT, branchId: UUID_BRANCH });
    assert.equal(services.length, 1);
    assert.equal(services[0].id, UUID_SVC);
    assert.equal(services[0].cover?.url, "https://api.alansar.sa/uploads/pitch.png");
    assert.equal(
      api.paths[0],
      `/api/v2/rentals/services?category_id=${UUID_CAT}&branch_id=${UUID_BRANCH}`,
    );
  } finally {
    api.restore();
  }
});

test("fetchRentalService returns null for non-UUID without fetch, and null on 404 envelope", async () => {
  // Non-UUID: no fetch call
  const apiNoFetch = mockFetch(() => {
    throw new Error("Should not be called");
  });
  try {
    const result = await fetchRentalService("not-a-uuid");
    assert.equal(result, null);
    assert.equal(apiNoFetch.paths.length, 0);
  } finally {
    apiNoFetch.restore();
  }

  // Upstream 404
  const api404 = mockFetch(() =>
    Response.json(
      { data: null, meta: null, error: { code: "NOT_FOUND", message: "NOT_FOUND" } },
      { status: 404 },
    ),
  );
  try {
    const result = await fetchRentalService(UUID_SVC);
    assert.equal(result, null);
    assert.deepEqual(api404.paths, [`/api/v2/rentals/services/${UUID_SVC}`]);
  } finally {
    api404.restore();
  }
});

test("fetchRentalService returns full detail and resolves cover, gallery, and addon images", async () => {
  const api = mockFetch(() =>
    Response.json({
      data: {
        id: UUID_SVC,
        mode: "DIRECT",
        name_ar: "ملعب كرة قدم",
        name_en: "Football Pitch",
        description_ar: "وصف الملعب",
        description_en: "Pitch description",
        allow_cancellation_request: true,
        cover: { id: "cov-1", url: "/uploads/cover.png", blurhash: "cov" },
        images: [{ id: "img-1", url: "/uploads/gallery1.png", blurhash: null, sort_order: 1 }],
        branch: { id: UUID_BRANCH, name_ar: "الفرع", name_en: "Branch" },
        categories: [{ id: UUID_CAT, name_ar: "ملاعب", name_en: "Pitches", image_url: "/uploads/cat.png", sort_order: 1, is_active: true }],
        addons: [
          {
            addon_id: "add-1",
            name_ar: "كرة قدم إضافية",
            name_en: "Extra ball",
            unit_ar: "كرة",
            unit_en: "ball",
            image_url: "/uploads/ball.png",
            unit_price: "25.00",
            free_quantity: 1,
            free_scope: "PER_BOOKING",
          },
        ],
        questions: [],
      },
      meta: null,
    }),
  );
  try {
    const detail = await fetchRentalService(UUID_SVC);
    assert.ok(detail);
    assert.equal(detail.id, UUID_SVC);
    assert.equal(detail.cover?.url, "https://api.alansar.sa/uploads/cover.png");
    assert.equal(detail.images[0].url, "https://api.alansar.sa/uploads/gallery1.png");
    assert.equal(detail.addons[0].image_url, "https://api.alansar.sa/uploads/ball.png");
    assert.equal(detail.categories[0].image_url, "https://api.alansar.sa/uploads/cat.png");
  } finally {
    api.restore();
  }
});

test("fetchRentalTerms returns terms on success and null on 404", async () => {
  let api = mockFetch(() =>
    Response.json({
      data: {
        id: "terms-1",
        version: 1,
        content_ar: "الشروط والأحكام",
        content_en: "Terms & Conditions",
        published_at: "2026-11-08T00:00:00.000Z",
      },
      meta: null,
    }),
  );
  try {
    const terms = await fetchRentalTerms();
    assert.ok(terms);
    assert.equal(terms.version, 1);
    assert.equal(terms.content_ar, "الشروط والأحكام");
    assert.deepEqual(api.paths, ["/api/v2/rentals/terms"]);
  } finally {
    api.restore();
  }

  api = mockFetch(() =>
    Response.json(
      { data: null, meta: null, error: { code: "NOT_FOUND", message: "NOT_FOUND" } },
      { status: 404 },
    ),
  );
  try {
    const terms = await fetchRentalTerms();
    assert.equal(terms, null);
  } finally {
    api.restore();
  }
});
