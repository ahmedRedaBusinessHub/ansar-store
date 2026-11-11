import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { GET as getSlots } from "../app/api/rentals/services/[id]/slots/route";
import { POST as previewBooking } from "../app/api/rentals/bookings/preview/route";
import { POST as createBooking } from "../app/api/rentals/bookings/route";
import { POST as createIntent } from "../app/api/rentals/bookings/[id]/intent/route";
import { rentalFailure } from "../app/api/rentals/shared";
import { UpstreamError } from "../lib/upstream";

process.env.ANSAR_API_BASE_URL = "http://api.test";

const SERVICE_ID = "11111111-1111-4111-8111-111111111111";
const SLOT_ID_1 = "22222222-2222-4222-8222-222222222222";
const SLOT_ID_2 = "33333333-3333-4333-8333-333333333333";
const ADDON_ID = "44444444-4444-4444-8444-444444444444";
const TERMS_ID = "55555555-5555-4555-8555-555555555555";
const BOOKING_ID = "66666666-6666-4666-8666-666666666666";
const PAYMENT_ID = "77777777-7777-4777-8777-777777777777";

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

const validCreateBody = {
  serviceId: SERVICE_ID,
  slotIds: [SLOT_ID_1, SLOT_ID_2],
  addons: [{ addonId: ADDON_ID, quantity: 2 }],
  answers: { notes: "please bring gear" },
  couponCode: "WELCOME10",
  pointsToSpend: 50,
  termsId: TERMS_ID,
  acceptTerms: true,
};

test("create without a cookie -> 401, no fetch", async () => {
  const api = mockApi({});
  try {
    const req = new NextRequest("http://shop.test/api/rentals/bookings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(validCreateBody),
    });
    const res = await createBooking(req);
    assert.equal(res.status, 401);
    const body = await res.json();
    assert.equal(body.error, "unauthenticated");
    assert.equal(api.calls.length, 0);
  } finally {
    api.restore();
  }
});

test("non-JSON content type -> 415", async () => {
  const api = mockApi({});
  try {
    const req = new NextRequest("http://shop.test/api/rentals/bookings", {
      method: "POST",
      headers: {
        cookie: "ansar_session=tok",
        "content-type": "text/plain",
      },
      body: JSON.stringify(validCreateBody),
    });
    const res = await createBooking(req);
    assert.equal(res.status, 415);
    const body = await res.json();
    assert.equal(body.error, "invalid_input");
    assert.equal(api.calls.length, 0);
  } finally {
    api.restore();
  }
});

test("create maps the camelCase body to snake_case and calls /api/v2/rentals/bookings: assert the upstream JSON body exactly", async () => {
  const api = mockApi({
    "POST /api/v2/rentals/bookings": {
      status: 201,
      body: {
        data: {
          booking: {
            id: BOOKING_ID,
            status: "PENDING_PAYMENT",
            total: "150.00",
            hold_expires_at: "2026-11-08T18:00:00.000Z",
          },
          requires_payment: true,
        },
        error: null,
        meta: null,
      },
    },
  });
  try {
    const req = new NextRequest("http://shop.test/api/rentals/bookings", {
      method: "POST",
      headers: {
        cookie: "ansar_session=valid_user_tok",
        "content-type": "application/json",
      },
      body: JSON.stringify(validCreateBody),
    });
    const res = await createBooking(req);
    assert.equal(res.status, 201);
    assert.equal(api.calls.length, 1);
    const call = api.calls[0];
    assert.equal(call.key, "POST /api/v2/rentals/bookings");
    assert.equal(call.auth, "Bearer valid_user_tok");
    assert.deepEqual(call.body, {
      service_id: SERVICE_ID,
      slot_ids: [SLOT_ID_1, SLOT_ID_2],
      addons: [{ addon_id: ADDON_ID, quantity: 2 }],
      answers: { notes: "please bring gear" },
      coupon_code: "WELCOME10",
      points_to_spend: 50,
      terms_id: TERMS_ID,
      accept_terms: true,
    });
  } finally {
    api.restore();
  }
});

test("upstream { data: { booking: {id, status: PENDING_PAYMENT, total: 150.00, hold_expires_at: ISO}, requires_payment: true } } -> 201 { id, status, total, holdExpiresAt, requiresPayment: true }", async () => {
  const iso = "2026-11-08T18:00:00.000Z";
  const api = mockApi({
    "POST /api/v2/rentals/bookings": {
      status: 201,
      body: {
        data: {
          booking: {
            id: BOOKING_ID,
            status: "PENDING_PAYMENT",
            total: "150.00",
            hold_expires_at: iso,
          },
          requires_payment: true,
        },
        error: null,
        meta: null,
      },
    },
  });
  try {
    const req = new NextRequest("http://shop.test/api/rentals/bookings", {
      method: "POST",
      headers: {
        cookie: "ansar_session=tok",
        "content-type": "application/json",
      },
      body: JSON.stringify(validCreateBody),
    });
    const res = await createBooking(req);
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.deepEqual(body, {
      id: BOOKING_ID,
      status: "PENDING_PAYMENT",
      total: "150.00",
      holdExpiresAt: iso,
      requiresPayment: true,
    });
  } finally {
    api.restore();
  }
});

test("a free booking (requires_payment: false) passes through requiresPayment: false", async () => {
  const api = mockApi({
    "POST /api/v2/rentals/bookings": {
      status: 201,
      body: {
        data: {
          booking: {
            id: BOOKING_ID,
            status: "PAID",
            total: "0.00",
            hold_expires_at: null,
          },
          requires_payment: false,
        },
        error: null,
        meta: null,
      },
    },
  });
  try {
    const req = new NextRequest("http://shop.test/api/rentals/bookings", {
      method: "POST",
      headers: {
        cookie: "ansar_session=tok",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        ...validCreateBody,
        couponCode: "100FREE",
      }),
    });
    const res = await createBooking(req);
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.deepEqual(body, {
      id: BOOKING_ID,
      status: "PAID",
      total: "0.00",
      holdExpiresAt: null,
      requiresPayment: false,
    });
  } finally {
    api.restore();
  }
});

test("upstream 409 SLOT_UNAVAILABLE -> 409 { error: booking_rejected, code: SLOT_UNAVAILABLE }", async () => {
  const api = mockApi({
    "POST /api/v2/rentals/bookings": {
      status: 409,
      body: {
        data: null,
        error: { code: "SLOT_UNAVAILABLE", message: "SLOT_UNAVAILABLE" },
        meta: null,
      },
    },
  });
  try {
    const req = new NextRequest("http://shop.test/api/rentals/bookings", {
      method: "POST",
      headers: {
        cookie: "ansar_session=tok",
        "content-type": "application/json",
      },
      body: JSON.stringify(validCreateBody),
    });
    const res = await createBooking(req);
    assert.equal(res.status, 409);
    const body = await res.json();
    assert.deepEqual(body, {
      error: "booking_rejected",
      code: "SLOT_UNAVAILABLE",
    });
  } finally {
    api.restore();
  }
});

test("upstream 401 -> 401 with Set-Cookie clearing ansar_session", async () => {
  const api = mockApi({
    "POST /api/v2/rentals/bookings": {
      status: 401,
      body: {
        data: null,
        error: { code: "UNAUTHORIZED", message: "Session expired" },
        meta: null,
      },
    },
  });
  try {
    const req = new NextRequest("http://shop.test/api/rentals/bookings", {
      method: "POST",
      headers: {
        cookie: "ansar_session=expired_tok",
        "content-type": "application/json",
      },
      body: JSON.stringify(validCreateBody),
    });
    const res = await createBooking(req);
    assert.equal(res.status, 401);
    const body = await res.json();
    assert.equal(body.error, "unauthenticated");
    const setCookie = res.headers.get("set-cookie") ?? "";
    assert.match(setCookie, /ansar_session=;/);
  } finally {
    api.restore();
  }
});

test("slots: a bad days (4) -> 400, no fetch. An upstream 404 (flag off) -> 404", async () => {
  const api = mockApi({
    [`GET /api/v2/rentals/services/${SERVICE_ID}/slots?days=3`]: {
      status: 404,
      body: {
        data: null,
        error: { code: "NOT_FOUND", message: "Rentals disabled" },
        meta: null,
      },
    },
  });
  try {
    // Bad days -> 400 without fetch
    const badReq = new NextRequest(
      `http://shop.test/api/rentals/services/${SERVICE_ID}/slots?days=4`,
    );
    const badRes = await getSlots(badReq, ctx(SERVICE_ID));
    assert.equal(badRes.status, 400);
    assert.equal(api.calls.length, 0);

    // Upstream 404 -> 404
    const goodReq = new NextRequest(
      `http://shop.test/api/rentals/services/${SERVICE_ID}/slots?days=3`,
    );
    const res404 = await getSlots(goodReq, ctx(SERVICE_ID));
    assert.equal(res404.status, 404);
    assert.equal(api.calls.length, 1);
  } finally {
    api.restore();
  }
});

test("slots: happy path returns { days: RentalSlotDay[] }", async () => {
  const slotDays = [
    {
      date: "2026-11-09",
      slots: [
        {
          id: SLOT_ID_1,
          start_time: "16:00",
          end_time: "17:00",
          price: "100.00",
          available: true,
        },
      ],
    },
  ];
  const api = mockApi({
    [`GET /api/v2/rentals/services/${SERVICE_ID}/slots?days=1&from=2026-11-09`]: {
      status: 200,
      body: {
        data: slotDays,
        error: null,
        meta: null,
      },
    },
  });
  try {
    const req = new NextRequest(
      `http://shop.test/api/rentals/services/${SERVICE_ID}/slots?days=1&from=2026-11-09`,
    );
    const res = await getSlots(req, ctx(SERVICE_ID));
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepEqual(body, { days: slotDays });
  } finally {
    api.restore();
  }
});

test("intent: a non-UUID id -> 400; calls /api/v2/payments/create-intent with entity_type: RENTAL_BOOKING", async () => {
  const api = mockApi({
    "POST /api/v2/payments/create-intent": {
      status: 201,
      body: {
        data: {
          payment_id: PAYMENT_ID,
          given_id: "given_123",
          amount: 15000,
          currency: "SAR",
          description: "حجز مرفق",
          entity_type: "RENTAL_BOOKING",
          entity_id: BOOKING_ID,
          sdk_config: {
            amount: 15000,
            currency: "SAR",
            description: "حجز مرفق",
            merchant_country_code: "SA",
            given_id: "given_123",
            metadata: {
              payment_id: PAYMENT_ID,
              entity_type: "RENTAL_BOOKING",
              entity_id: BOOKING_ID,
            },
          },
        },
        error: null,
        meta: null,
      },
    },
  });
  try {
    // Non-UUID id -> 400, no fetch
    const badReq = new NextRequest(`http://shop.test/api/rentals/bookings/not-a-uuid/intent`, {
      method: "POST",
      headers: {
        cookie: "ansar_session=tok",
        "content-type": "application/json",
      },
      body: "{}",
    });
    const badRes = await createIntent(badReq, ctx("not-a-uuid"));
    assert.equal(badRes.status, 400);
    assert.equal(api.calls.length, 0);

    // Valid UUID calls create-intent
    const goodReq = new NextRequest(`http://shop.test/api/rentals/bookings/${BOOKING_ID}/intent`, {
      method: "POST",
      headers: {
        cookie: "ansar_session=tok",
        "content-type": "application/json",
      },
      body: "{}",
    });
    const res = await createIntent(goodReq, ctx(BOOKING_ID));
    assert.equal(res.status, 201);
    assert.equal(api.calls.length, 1);
    const call = api.calls[0];
    assert.equal(call.key, "POST /api/v2/payments/create-intent");
    assert.deepEqual(call.body, {
      entity_type: "RENTAL_BOOKING",
      entity_id: BOOKING_ID,
    });
    const body = await res.json();
    assert.equal(body.paymentId, PAYMENT_ID);
    assert.equal(body.amountHalalah, 15000);
  } finally {
    api.restore();
  }
});

test("preview maps camelCase to snake_case and returns RentalPricePreview", async () => {
  const previewData = {
    slots: [
      {
        slot_id: SLOT_ID_1,
        date: "2026-11-09",
        start_time: "16:00",
        end_time: "17:00",
        price: "100.00",
      },
    ],
    addons: [
      {
        addon_id: ADDON_ID,
        name_ar: "كرات تدريب",
        unit_ar: "كرة",
        quantity: 2,
        free_allowance: 1,
        chargeable: 1,
        unit_price: "20.00",
        line_total: "20.00",
      },
    ],
    slots_subtotal: "100.00",
    addons_subtotal: "20.00",
    gross_total: "120.00",
    discount: {
      coupon: "0.00",
      points_spent: 0,
      points_value: "0.00",
      total: "0.00",
    },
    total: "120.00",
    coupon_valid: true,
    coupon_message: null,
  };

  const api = mockApi({
    "POST /api/v2/rentals/bookings/preview": {
      status: 200,
      body: {
        data: previewData,
        error: null,
        meta: null,
      },
    },
  });
  try {
    const previewReqBody = {
      serviceId: SERVICE_ID,
      slotIds: [SLOT_ID_1],
      addons: [{ addonId: ADDON_ID, quantity: 2 }],
      answers: { level: "amateur" },
      couponCode: "DISCOUNT",
      pointsToSpend: 0,
    };
    const req = new NextRequest("http://shop.test/api/rentals/bookings/preview", {
      method: "POST",
      headers: {
        cookie: "ansar_session=tok",
        "content-type": "application/json",
      },
      body: JSON.stringify(previewReqBody),
    });
    const res = await previewBooking(req);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepEqual(body, previewData);

    assert.equal(api.calls.length, 1);
    assert.deepEqual(api.calls[0].body, {
      service_id: SERVICE_ID,
      slot_ids: [SLOT_ID_1],
      addons: [{ addon_id: ADDON_ID, quantity: 2 }],
      answers: { level: "amateur" },
      coupon_code: "DISCOUNT",
      points_to_spend: 0,
    });
  } finally {
    api.restore();
  }
});

test("preview: requires auth and JSON, validates body", async () => {
  const reqNoCookie = new NextRequest("http://shop.test/api/rentals/bookings/preview", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ serviceId: SERVICE_ID, slotIds: [SLOT_ID_1] }),
  });
  assert.equal((await previewBooking(reqNoCookie)).status, 401);

  const reqNonJson = new NextRequest("http://shop.test/api/rentals/bookings/preview", {
    method: "POST",
    headers: { cookie: "ansar_session=tok", "content-type": "text/plain" },
    body: "{}",
  });
  assert.equal((await previewBooking(reqNonJson)).status, 415);

  const reqBadBody = new NextRequest("http://shop.test/api/rentals/bookings/preview", {
    method: "POST",
    headers: { cookie: "ansar_session=tok", "content-type": "application/json" },
    body: JSON.stringify({ serviceId: "not-a-uuid", slotIds: [] }),
  });
  assert.equal((await previewBooking(reqBadBody)).status, 400);
});

test("create: validates required fields (termsId, acceptTerms)", async () => {
  const noTerms = new NextRequest("http://shop.test/api/rentals/bookings", {
    method: "POST",
    headers: { cookie: "ansar_session=tok", "content-type": "application/json" },
    body: JSON.stringify({ ...validCreateBody, termsId: undefined }),
  });
  assert.equal((await createBooking(noTerms)).status, 400);

  const noAccept = new NextRequest("http://shop.test/api/rentals/bookings", {
    method: "POST",
    headers: { cookie: "ansar_session=tok", "content-type": "application/json" },
    body: JSON.stringify({ ...validCreateBody, acceptTerms: false }),
  });
  assert.equal((await createBooking(noAccept)).status, 400);
});

test("create: enforces IP rate limit after 20 attempts", async () => {
  const testIp = "192.168.10.99";
  const api = mockApi({
    "POST /api/v2/rentals/bookings": {
      status: 201,
      body: {
        data: {
          booking: {
            id: BOOKING_ID,
            status: "PENDING_PAYMENT",
            total: "150.00",
            hold_expires_at: null,
          },
          requires_payment: true,
        },
        error: null,
        meta: null,
      },
    },
  });
  try {
    for (let i = 0; i < 20; i++) {
      const req = new NextRequest("http://shop.test/api/rentals/bookings", {
        method: "POST",
        headers: {
          cookie: "ansar_session=tok",
          "content-type": "application/json",
          "x-real-ip": testIp,
        },
        body: JSON.stringify(validCreateBody),
      });
      const res = await createBooking(req);
      assert.equal(res.status, 201);
    }
    // 21st attempt from same IP should be blocked with 429
    const req21 = new NextRequest("http://shop.test/api/rentals/bookings", {
      method: "POST",
      headers: {
        cookie: "ansar_session=tok",
        "content-type": "application/json",
        "x-real-ip": testIp,
      },
      body: JSON.stringify(validCreateBody),
    });
    const res21 = await createBooking(req21);
    assert.equal(res21.status, 429);
    const body21 = await res21.json();
    assert.equal(body21.error, "rate_limited");
  } finally {
    api.restore();
  }
});

test("intent: requires auth and JSON, handles ENTITY_NOT_AWAITING_PAYMENT", async () => {
  const noCookie = new NextRequest(`http://shop.test/api/rentals/bookings/${BOOKING_ID}/intent`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  });
  assert.equal((await createIntent(noCookie, ctx(BOOKING_ID))).status, 401);

  const nonJson = new NextRequest(`http://shop.test/api/rentals/bookings/${BOOKING_ID}/intent`, {
    method: "POST",
    headers: { cookie: "ansar_session=tok", "content-type": "text/plain" },
    body: "{}",
  });
  assert.equal((await createIntent(nonJson, ctx(BOOKING_ID))).status, 415);

  const api = mockApi({
    "POST /api/v2/payments/create-intent": {
      status: 409,
      body: {
        data: null,
        error: { code: "ENTITY_NOT_AWAITING_PAYMENT", message: "Not awaiting payment" },
        meta: null,
      },
    },
  });
  try {
    const req = new NextRequest(`http://shop.test/api/rentals/bookings/${BOOKING_ID}/intent`, {
      method: "POST",
      headers: { cookie: "ansar_session=tok", "content-type": "application/json" },
      body: "{}",
    });
    const res = await createIntent(req, ctx(BOOKING_ID));
    assert.equal(res.status, 409);
    const body = await res.json();
    assert.deepEqual(body, {
      error: "booking_rejected",
      code: "ENTITY_NOT_AWAITING_PAYMENT",
    });
  } finally {
    api.restore();
  }
});

test("slots: validates serviceId and from query parameter", async () => {
  const nonUuid = new NextRequest(
    "http://shop.test/api/rentals/services/not-a-uuid/slots?days=1",
  );
  assert.equal((await getSlots(nonUuid, ctx("not-a-uuid"))).status, 400);

  const badFrom = new NextRequest(
    `http://shop.test/api/rentals/services/${SERVICE_ID}/slots?days=1&from=2026-13-40`,
  );
  assert.equal((await getSlots(badFrom, ctx(SERVICE_ID))).status, 400);
});

test("rentalFailure maps statuses correctly", () => {
  const err429 = new UpstreamError(429, "RATE_LIMIT_EXCEEDED");
  const res429 = rentalFailure(err429);
  assert.equal(res429.status, 429);

  const err404 = new UpstreamError(404, "NOT_FOUND");
  const res404 = rentalFailure(err404);
  assert.equal(res404.status, 404);

  const err403 = new UpstreamError(403, "FORBIDDEN");
  const res403 = rentalFailure(err403);
  assert.equal(res403.status, 404);

  const err422 = new UpstreamError(422, "INSUFFICIENT_POINTS");
  const res422 = rentalFailure(err422);
  assert.equal(res422.status, 422);

  const err500 = new UpstreamError(500, "SERVER_ERROR");
  const res500 = rentalFailure(err500);
  assert.equal(res500.status, 503);

  const errUnknown = new Error("network down");
  const resUnknown = rentalFailure(errUnknown);
  assert.equal(resUnknown.status, 503);
});

