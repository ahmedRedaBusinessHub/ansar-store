import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { POST as createQuote } from "../app/api/rentals/quote-requests/route";
import { GET as getQuote } from "../app/api/rentals/quote-requests/[id]/route";
import { POST as cancelQuote } from "../app/api/rentals/quote-requests/[id]/cancel/route";
import { GET as getMyRentals } from "../app/api/rentals/me/route";
import { GET as getBooking } from "../app/api/rentals/bookings/[id]/route";
import { POST as requestCancellation } from "../app/api/rentals/bookings/[id]/cancellation/route";

process.env.ANSAR_API_BASE_URL = "http://api.test";

const SERVICE_ID = "11111111-1111-4111-8111-111111111111";
const ADDON_ID = "44444444-4444-4444-8444-444444444444";
const TERMS_ID = "55555555-5555-4555-8555-555555555555";
const BOOKING_ID = "66666666-6666-4666-8666-666666666666";
const QUOTE_ID = "88888888-8888-4888-8888-888888888888";

type Call = { key: string; path: string; body: unknown; auth: string | null; headers: Record<string, string> };

function mockApi(routes: Record<string, { status: number; body: unknown }>) {
  const calls: Call[] = [];
  const fetchMock = mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const parsedUrl = new URL(url);
    const key = `${init.method ?? "GET"} ${parsedUrl.pathname}`;
    const headersObj: Record<string, string> = {};
    if (init.headers) {
      if (typeof (init.headers as Headers).forEach === "function") {
        (init.headers as Headers).forEach((val, k) => {
          headersObj[k.toLowerCase()] = val;
        });
      } else {
        for (const [k, v] of Object.entries(init.headers as Record<string, string>)) {
          headersObj[k.toLowerCase()] = v;
        }
      }
    }
    calls.push({
      key,
      path: parsedUrl.pathname + parsedUrl.search,
      body: init.body ? JSON.parse(String(init.body)) : undefined,
      auth: headersObj.authorization ?? null,
      headers: headersObj,
    });
    const reply = routes[key] ?? routes[`${init.method ?? "GET"} ${parsedUrl.pathname}${parsedUrl.search}`];
    if (!reply) {
      throw new Error(`unexpected fetch ${key} (url: ${parsedUrl.pathname}${parsedUrl.search})`);
    }
    return Response.json(reply.body, { status: reply.status });
  });
  return { calls, restore: () => fetchMock.mock.restore() };
}

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

const jsonRequest = (url: string, init: { method?: string; body?: string } = {}) =>
  new NextRequest(url, {
    method: init.method,
    body: init.body,
    headers: {
      cookie: "ansar_session=tok",
      "content-type": "application/json",
    },
  });

const validQuoteBody = {
  serviceId: SERVICE_ID,
  addons: [{ addonId: ADDON_ID, quantity: 3 }],
  answers: { audience: "families" },
  termsId: TERMS_ID,
  acceptTerms: true,
};

// ---------------------------------------------------------------------------
// POST /api/rentals/quote-requests
// ---------------------------------------------------------------------------

test("quote create: no cookie -> 401, no fetch", async () => {
  const api = mockApi({});
  try {
    const req = new NextRequest("http://shop.test/api/rentals/quote-requests", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(validQuoteBody),
    });
    const res = await createQuote(req);
    assert.equal(res.status, 401);
    assert.equal((await res.json()).error, "unauthenticated");
    assert.equal(api.calls.length, 0);
  } finally {
    api.restore();
  }
});

test("quote create: non-JSON content type -> 415", async () => {
  const api = mockApi({});
  try {
    const req = new NextRequest("http://shop.test/api/rentals/quote-requests", {
      method: "POST",
      headers: { cookie: "ansar_session=tok", "content-type": "text/plain" },
      body: JSON.stringify(validQuoteBody),
    });
    const res = await createQuote(req);
    assert.equal(res.status, 415);
    assert.equal(api.calls.length, 0);
  } finally {
    api.restore();
  }
});

test("quote create: maps camelCase to snake_case and returns { id, status }", async () => {
  const api = mockApi({
    "POST /api/v2/rentals/quote-requests": {
      status: 201,
      body: {
        data: { quote_request: { id: QUOTE_ID, status: "NEW" } },
        error: null,
        meta: null,
      },
    },
  });
  try {
    const res = await createQuote(jsonRequest("http://shop.test/api/rentals/quote-requests", {
      method: "POST",
      body: JSON.stringify(validQuoteBody),
    }));
    assert.equal(res.status, 201);
    assert.equal(api.calls.length, 1);
    const call = api.calls[0];
    assert.equal(call.key, "POST /api/v2/rentals/quote-requests");
    assert.equal(call.auth, "Bearer tok");
    assert.deepEqual(call.body, {
      service_id: SERVICE_ID,
      addons: [{ addon_id: ADDON_ID, quantity: 3 }],
      answers: { audience: "families" },
      terms_id: TERMS_ID,
      accept_terms: true,
    });
    assert.deepEqual(await res.json(), { id: QUOTE_ID, status: "NEW" });
  } finally {
    api.restore();
  }
});

test("quote create: invalid body (acceptTerms false, bad ids) -> 400, no fetch", async () => {
  const api = mockApi({});
  try {
    const noAccept = await createQuote(jsonRequest("http://shop.test/api/rentals/quote-requests", {
      method: "POST",
      body: JSON.stringify({ ...validQuoteBody, acceptTerms: false }),
    }));
    assert.equal(noAccept.status, 400);

    const badTerms = await createQuote(jsonRequest("http://shop.test/api/rentals/quote-requests", {
      method: "POST",
      body: JSON.stringify({ ...validQuoteBody, termsId: "not-a-uuid" }),
    }));
    assert.equal(badTerms.status, 400);
    assert.equal(api.calls.length, 0);
  } finally {
    api.restore();
  }
});

test("quote create: upstream 409 NOT_QUOTE_SERVICE -> 409 booking_rejected with code", async () => {
  const api = mockApi({
    "POST /api/v2/rentals/quote-requests": {
      status: 409,
      body: { data: null, error: { code: "NOT_QUOTE_SERVICE", message: "direct only" }, meta: null },
    },
  });
  try {
    const res = await createQuote(jsonRequest("http://shop.test/api/rentals/quote-requests", {
      method: "POST",
      body: JSON.stringify(validQuoteBody),
    }));
    assert.equal(res.status, 409);
    assert.deepEqual(await res.json(), { error: "booking_rejected", code: "NOT_QUOTE_SERVICE" });
  } finally {
    api.restore();
  }
});

// ---------------------------------------------------------------------------
// GET /api/rentals/quote-requests/[id]
// ---------------------------------------------------------------------------

test("quote detail: no cookie -> 401; non-UUID id -> 400, no fetch", async () => {
  const api = mockApi({});
  try {
    const noCookie = await getQuote(
      new NextRequest("http://shop.test/api/rentals/quote-requests/x"),
      ctx(QUOTE_ID),
    );
    assert.equal(noCookie.status, 401);

    const badId = await getQuote(
      new NextRequest("http://shop.test/api/rentals/quote-requests/x", { headers: { cookie: "ansar_session=tok" } }),
      ctx("not-a-uuid"),
    );
    assert.equal(badId.status, 400);
    assert.equal(api.calls.length, 0);
  } finally {
    api.restore();
  }
});

test("quote detail: returns the upstream data unchanged (snake_case)", async () => {
  const detail = {
    id: QUOTE_ID,
    status: "OFFER_SENT",
    service: { id: SERVICE_ID, name_ar: "ملعب كرة القدم" },
    branch: { id: SERVICE_ID, name_ar: "الفرع الرئيسي" },
    answers: [{ question_id: "q1", label_ar: "الجمهور", type: "SHORT_TEXT", value: "عائلات", display_ar: "عائلات" }],
    addons: [{ addon_id: ADDON_ID, name_ar: "مدرب", unit_ar: "ساعة", quantity: 2 }],
    offer: { amount: "500.00", event_at: "2026-11-20T18:00:00.000Z", details: "عرض خاص", expires_at: "2026-11-15T00:00:00.000Z", sent_at: "2026-11-10T00:00:00.000Z" },
    close_reason: null,
    created_at: "2026-11-09T00:00:00.000Z",
    activity: [{ type: "OFFER_SENT", body: "تم إرسال العرض", created_at: "2026-11-10T00:00:00.000Z" }],
  };
  const api = mockApi({
    [`GET /api/v2/rentals/quote-requests/${QUOTE_ID}`]: {
      status: 200,
      body: { data: detail, error: null, meta: null },
    },
  });
  try {
    const res = await getQuote(
      new NextRequest(`http://shop.test/api/rentals/quote-requests/${QUOTE_ID}`, { headers: { cookie: "ansar_session=tok" } }),
      ctx(QUOTE_ID),
    );
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), detail);
  } finally {
    api.restore();
  }
});

test("quote detail: upstream 404 -> 404 not_found", async () => {
  const api = mockApi({
    [`GET /api/v2/rentals/quote-requests/${QUOTE_ID}`]: {
      status: 404,
      body: { data: null, error: { code: "NOT_FOUND", message: "NOT_FOUND" }, meta: null },
    },
  });
  try {
    const res = await getQuote(
      new NextRequest(`http://shop.test/api/rentals/quote-requests/${QUOTE_ID}`, { headers: { cookie: "ansar_session=tok" } }),
      ctx(QUOTE_ID),
    );
    assert.equal(res.status, 404);
    assert.equal((await res.json()).error, "not_found");
  } finally {
    api.restore();
  }
});

// ---------------------------------------------------------------------------
// POST /api/rentals/quote-requests/[id]/cancel
// ---------------------------------------------------------------------------

test("quote cancel: no cookie -> 401; non-UUID -> 400; upstream 409 INVALID_STATE -> 409 with code", async () => {
  const api = mockApi({
    [`POST /api/v2/rentals/quote-requests/${QUOTE_ID}/cancel`]: {
      status: 409,
      body: { data: null, error: { code: "INVALID_STATE", message: "confirmed" }, meta: null },
    },
  });
  try {
    const noCookie = await cancelQuote(new NextRequest(`http://shop.test/api/rentals/quote-requests/${QUOTE_ID}/cancel`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    }), ctx(QUOTE_ID));
    assert.equal(noCookie.status, 401);

    const badId = await cancelQuote(jsonRequest("http://shop.test/api/rentals/quote-requests/x/cancel", { method: "POST", body: "{}" }), ctx("not-a-uuid"));
    assert.equal(badId.status, 400);

    const res = await cancelQuote(jsonRequest(`http://shop.test/api/rentals/quote-requests/${QUOTE_ID}/cancel`, { method: "POST", body: "{}" }), ctx(QUOTE_ID));
    assert.equal(res.status, 409);
    assert.deepEqual(await res.json(), { error: "booking_rejected", code: "INVALID_STATE" });
    assert.equal(api.calls.length, 1);
  } finally {
    api.restore();
  }
});

test("quote cancel: happy path returns the upstream data", async () => {
  const data = { quote_request: { id: QUOTE_ID, status: "CANCELLED_BY_CUSTOMER" } };
  const api = mockApi({
    [`POST /api/v2/rentals/quote-requests/${QUOTE_ID}/cancel`]: {
      status: 200,
      body: { data, error: null, meta: null },
    },
  });
  try {
    const res = await cancelQuote(jsonRequest(`http://shop.test/api/rentals/quote-requests/${QUOTE_ID}/cancel`, { method: "POST", body: "{}" }), ctx(QUOTE_ID));
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), data);
  } finally {
    api.restore();
  }
});

// ---------------------------------------------------------------------------
// GET /api/rentals/me
// ---------------------------------------------------------------------------

test("me: no cookie -> 401", async () => {
  const api = mockApi({});
  try {
    const res = await getMyRentals(new NextRequest("http://shop.test/api/rentals/me"));
    assert.equal(res.status, 401);
    assert.equal(api.calls.length, 0);
  } finally {
    api.restore();
  }
});

test("me: passes page through and computes hasMore from the upstream meta", async () => {
  const items = [
    {
      kind: "BOOKING",
      id: BOOKING_ID,
      status: "PAID",
      service: { id: SERVICE_ID, name_ar: "ملعب كرة القدم" },
      created_at: "2026-11-08T00:00:00.000Z",
      first_slot: { date: "2026-11-12", start_time: "16:00" },
      total: "150.00",
      offer_amount: null,
    },
  ];
  const api = mockApi({
    "GET /api/v2/rentals/me?page=2&perPage=20": {
      status: 200,
      body: { data: items, error: null, meta: { page: 2, totalCount: 45, pagesCount: 3 } },
    },
  });
  try {
    const res = await getMyRentals(new NextRequest("http://shop.test/api/rentals/me?page=2", { headers: { cookie: "ansar_session=tok" } }));
    assert.equal(res.status, 200);
    assert.equal(api.calls.length, 1);
    assert.equal(api.calls[0].path, "/api/v2/rentals/me?page=2&perPage=20");
    assert.deepEqual(await res.json(), { items, page: 2, hasMore: true });
  } finally {
    api.restore();
  }
});

test("me: last page has hasMore false; absent page defaults to 1", async () => {
  const api = mockApi({
    "GET /api/v2/rentals/me?page=1&perPage=20": {
      status: 200,
      body: { data: [], error: null, meta: { page: 1, totalCount: 3, pagesCount: 1 } },
    },
    "GET /api/v2/rentals/me?page=3&perPage=20": {
      status: 200,
      body: { data: [], error: null, meta: { page: 3, totalCount: 45, pagesCount: 3 } },
    },
  });
  try {
    const first = await getMyRentals(new NextRequest("http://shop.test/api/rentals/me", { headers: { cookie: "ansar_session=tok" } }));
    assert.equal(first.status, 200);
    assert.deepEqual(await first.json(), { items: [], page: 1, hasMore: false });

    const last = await getMyRentals(new NextRequest("http://shop.test/api/rentals/me?page=3", { headers: { cookie: "ansar_session=tok" } }));
    assert.deepEqual((await last.json()).hasMore, false);
  } finally {
    api.restore();
  }
});

test("me: invalid page -> 400, no fetch", async () => {
  const api = mockApi({});
  try {
    const bad = await getMyRentals(new NextRequest("http://shop.test/api/rentals/me?page=0", { headers: { cookie: "ansar_session=tok" } }));
    assert.equal(bad.status, 400);
    const junk = await getMyRentals(new NextRequest("http://shop.test/api/rentals/me?page=x", { headers: { cookie: "ansar_session=tok" } }));
    assert.equal(junk.status, 400);
    assert.equal(api.calls.length, 0);
  } finally {
    api.restore();
  }
});

// ---------------------------------------------------------------------------
// GET /api/rentals/bookings/[id]
// ---------------------------------------------------------------------------

test("booking detail: no cookie -> 401; non-UUID -> 400; returns the upstream data unchanged", async () => {
  const detail = {
    id: BOOKING_ID,
    status: "PAID",
    cancel_reason: null,
    hold_expires_at: null,
    service: { id: SERVICE_ID, name_ar: "ملعب كرة القدم" },
    branch: { id: SERVICE_ID, name_ar: "الفرع الرئيسي" },
    slots: [{ slot_id: "22222222-2222-4222-8222-222222222222", date: "2026-11-12", start_time: "16:00", end_time: "17:00", price: "100.00" }],
    addons: [{ addon_id: ADDON_ID, name_ar: "مدرب", unit_ar: "ساعة", quantity: 1, free_allowance: 0, unit_price: "50.00", line_total: "50.00" }],
    answers: [],
    slots_subtotal: "100.00",
    addons_subtotal: "50.00",
    discount_amount: "0.00",
    points_spent: 0,
    total: "150.00",
    refunded_amount: "0.00",
    paid_at: "2026-11-08T12:00:00.000Z",
    cancelled_at: null,
    terms_version: 1,
    payment: { id: "77777777-7777-4777-8777-777777777777", status: "PAID" },
    invoice_ids: [],
    activity: [{ type: "PAYMENT_RECEIVED", body: "تم استلام الدفع", created_at: "2026-11-08T12:00:00.000Z" }],
    cancellation: { allowed: true, pending_request_id: null },
  };
  const api = mockApi({
    [`GET /api/v2/rentals/bookings/${BOOKING_ID}`]: {
      status: 200,
      body: { data: detail, error: null, meta: null },
    },
  });
  try {
    const noCookie = await getBooking(new NextRequest(`http://shop.test/api/rentals/bookings/${BOOKING_ID}`), ctx(BOOKING_ID));
    assert.equal(noCookie.status, 401);

    const badId = await getBooking(new NextRequest("http://shop.test/api/rentals/bookings/x", { headers: { cookie: "ansar_session=tok" } }), ctx("not-a-uuid"));
    assert.equal(badId.status, 400);
    assert.equal(api.calls.length, 0);

    const res = await getBooking(new NextRequest(`http://shop.test/api/rentals/bookings/${BOOKING_ID}`, { headers: { cookie: "ansar_session=tok" } }), ctx(BOOKING_ID));
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), detail);
  } finally {
    api.restore();
  }
});

// ---------------------------------------------------------------------------
// POST /api/rentals/bookings/[id]/cancellation
// ---------------------------------------------------------------------------

test("cancellation: no cookie -> 401; non-JSON -> 415; non-UUID -> 400", async () => {
  const api = mockApi({});
  try {
    const noCookie = await requestCancellation(new NextRequest(`http://shop.test/api/rentals/bookings/${BOOKING_ID}/cancellation`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ reason: "تغيير الموعد" }),
    }), ctx(BOOKING_ID));
    assert.equal(noCookie.status, 401);

    const nonJson = await requestCancellation(new NextRequest(`http://shop.test/api/rentals/bookings/${BOOKING_ID}/cancellation`, {
      method: "POST",
      headers: { cookie: "ansar_session=tok", "content-type": "text/plain" },
      body: JSON.stringify({ reason: "تغيير الموعد" }),
    }), ctx(BOOKING_ID));
    assert.equal(nonJson.status, 415);

    const badId = await requestCancellation(jsonRequest("http://shop.test/api/rentals/bookings/x/cancellation", { method: "POST", body: JSON.stringify({ reason: "سبب" }) }), ctx("not-a-uuid"));
    assert.equal(badId.status, 400);
    assert.equal(api.calls.length, 0);
  } finally {
    api.restore();
  }
});

test("cancellation: an empty reason -> 400 with no fetch", async () => {
  const api = mockApi({});
  try {
    const empty = await requestCancellation(jsonRequest(`http://shop.test/api/rentals/bookings/${BOOKING_ID}/cancellation`, { method: "POST", body: JSON.stringify({ reason: "  " }) }), ctx(BOOKING_ID));
    assert.equal(empty.status, 400);
    const missing = await requestCancellation(jsonRequest(`http://shop.test/api/rentals/bookings/${BOOKING_ID}/cancellation`, { method: "POST", body: "{}" }), ctx(BOOKING_ID));
    assert.equal(missing.status, 400);
    const tooLong = await requestCancellation(jsonRequest(`http://shop.test/api/rentals/bookings/${BOOKING_ID}/cancellation`, { method: "POST", body: JSON.stringify({ reason: "س".repeat(501) }) }), ctx(BOOKING_ID));
    assert.equal(tooLong.status, 400);
    assert.equal(api.calls.length, 0);
  } finally {
    api.restore();
  }
});

test("cancellation: maps to the exact upstream body { purchase_type: RENTAL_BOOKING, purchase_id, reason }", async () => {
  const created = {
    id: "99999999-9999-4999-8999-999999999999",
    purchase_type: "RENTAL_BOOKING",
    purchase_id: BOOKING_ID,
    status: "pending",
    refund_amount: null,
    reason: "تغيير الموعد",
    created_at: "2026-11-08T12:00:00.000Z",
    refunded_at: null,
  };
  const api = mockApi({
    "POST /api/v2/cancellation-requests": {
      status: 201,
      body: { data: created, error: null, meta: null },
    },
  });
  try {
    const res = await requestCancellation(jsonRequest(`http://shop.test/api/rentals/bookings/${BOOKING_ID}/cancellation`, {
      method: "POST",
      body: JSON.stringify({ reason: " تغيير الموعد " }),
    }), ctx(BOOKING_ID));
    assert.equal(res.status, 201);
    assert.equal(api.calls.length, 1);
    assert.equal(api.calls[0].key, "POST /api/v2/cancellation-requests");
    assert.equal(api.calls[0].auth, "Bearer tok");
    assert.deepEqual(api.calls[0].body, {
      purchase_type: "RENTAL_BOOKING",
      purchase_id: BOOKING_ID,
      reason: "تغيير الموعد",
    });
    assert.deepEqual(await res.json(), created);
  } finally {
    api.restore();
  }
});

test("cancellation: upstream 409 ALREADY_REQUESTED -> 409 booking_rejected with code", async () => {
  const api = mockApi({
    "POST /api/v2/cancellation-requests": {
      status: 409,
      body: { data: null, error: { code: "ALREADY_REQUESTED", message: "already" }, meta: null },
    },
  });
  try {
    const res = await requestCancellation(jsonRequest(`http://shop.test/api/rentals/bookings/${BOOKING_ID}/cancellation`, {
      method: "POST",
      body: JSON.stringify({ reason: "تغيير الموعد" }),
    }), ctx(BOOKING_ID));
    assert.equal(res.status, 409);
    assert.deepEqual(await res.json(), { error: "booking_rejected", code: "ALREADY_REQUESTED" });
  } finally {
    api.restore();
  }
});
