import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { POST as bindRoute } from "../app/api/payments/[id]/provider-ref/route";
import { bindProviderPayment, ProviderBindingError } from "../lib/moyasar-binding";

process.env.ANSAR_API_BASE_URL = "http://api.test";
const P = "350da084-1940-429a-9794-03df3530fb94";
const MOY = "216fd39d-0f7a-428f-991b-65f007160791";
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const post = (body: unknown, cookie = "ansar_session=tok") => new NextRequest(`http://shop.test/api/payments/${P}/provider-ref`, {
  method: "POST", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify(body),
});

test("provider-ref route forwards the Moyasar id to web-api with the session token", async () => {
  const calls: { url: string; body: unknown; auth: string | null }[] = [];
  const fetchMock = mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    calls.push({ url: new URL(url).pathname, body: JSON.parse(String(init.body)), auth: (init.headers as Record<string, string>).Authorization ?? null });
    return Response.json({ data: { payment_id: P, bound: true, status: "INITIATED" }, meta: null, error: null });
  });
  try {
    const response = await bindRoute(post({ providerPaymentId: MOY }), ctx(P));
    assert.equal(response.status, 200);
    assert.deepEqual(calls, [{ url: `/api/v2/payments/${P}/provider-ref`, body: { provider_payment_id: MOY }, auth: "Bearer tok" }]);
  } finally {
    fetchMock.mock.restore();
  }
});

test("provider-ref route refuses no session, bad ids and malformed provider ids", async () => {
  assert.equal((await bindRoute(post({ providerPaymentId: MOY }, ""), ctx(P))).status, 401);
  assert.equal((await bindRoute(post({ providerPaymentId: MOY }), ctx("x"))).status, 400);
  assert.equal((await bindRoute(post({ providerPaymentId: "../x" }), ctx(P))).status, 400);
  assert.equal((await bindRoute(post({}), ctx(P))).status, 400);
});

test("bindProviderPayment posts the Moyasar id once on success", async () => {
  const seen: unknown[] = [];
  const fetcher = (async (url: string, init: RequestInit) => {
    seen.push([url, JSON.parse(String(init.body))]);
    return new Response("{}", { status: 200 });
  }) as unknown as typeof fetch;
  await bindProviderPayment(P, { id: MOY }, fetcher);
  assert.deepEqual(seen, [[`/api/payments/${P}/provider-ref`, { providerPaymentId: MOY }]]);
});

test("bindProviderPayment retries transient failures, then throws so the form stops before 3-D Secure", async () => {
  let n = 0;
  const flaky = (async () => { n++; if (n < 3) throw new Error("offline"); return new Response("{}", { status: 200 }); }) as unknown as typeof fetch;
  await bindProviderPayment(P, { id: MOY }, flaky);
  assert.equal(n, 3);

  let m = 0;
  const down = (async () => { m++; return new Response("{}", { status: 502 }); }) as unknown as typeof fetch;
  await assert.rejects(bindProviderPayment(P, { id: MOY }, down), ProviderBindingError);
  assert.equal(m, 3);
});

test("bindProviderPayment does not retry a permanent refusal, and refuses a payment without an id", async () => {
  let n = 0;
  const mismatch = (async () => { n++; return new Response("{}", { status: 409 }); }) as unknown as typeof fetch;
  await assert.rejects(bindProviderPayment(P, { id: MOY }, mismatch), ProviderBindingError);
  assert.equal(n, 1);
  await assert.rejects(bindProviderPayment(P, {}, mismatch), ProviderBindingError);
});

test("every web-api call identifies the storefront (Payment.source = WEB)", async () => {
  const { upstreamHeaders } = await import("../lib/upstream");
  assert.equal(upstreamHeaders({})["X-Api-Client"], "storefront");
  assert.equal(upstreamHeaders({ token: "t", body: {} })["X-Api-Client"], "storefront");
});
