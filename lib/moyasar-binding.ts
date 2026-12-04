/**
 * Moyasar's web payment form cannot send our `given_id`, so Moyasar gives the
 * charge its own id and the webhook cannot match it to our payment. The form's
 * `on_completed` hook runs right after Moyasar creates the charge and BEFORE
 * the 3-D Secure redirect, and the form waits for the promise it returns.
 *
 * This records the Moyasar id on our payment (web-api verifies it against
 * Moyasar). If it cannot be recorded, it throws: the form then stops before
 * 3-D Secure, so the shopper is never debited for a charge we cannot match.
 */

const RETRY_DELAYS_MS = [0, 1000, 2500];
/** Answers that will not change on retry. 404 is retried: Moyasar may not list a brand-new charge yet. */
const PERMANENT = new Set([400, 401, 403, 409, 415]);

export class ProviderBindingError extends Error {
  constructor(readonly status: number | null) {
    super("moyasar_binding_failed");
    this.name = "ProviderBindingError";
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function bindProviderPayment(
  paymentId: string,
  moyasarPayment: { id?: unknown } | null | undefined,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  const providerPaymentId = typeof moyasarPayment?.id === "string" ? moyasarPayment.id : "";
  if (!providerPaymentId) throw new ProviderBindingError(null);

  let lastStatus: number | null = null;
  for (const delay of RETRY_DELAYS_MS) {
    if (delay) await sleep(delay);
    try {
      const response = await fetcher(`/api/payments/${paymentId}/provider-ref`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ providerPaymentId }),
      });
      if (response.ok) return;
      lastStatus = response.status;
      if (PERMANENT.has(response.status)) break;
    } catch {
      lastStatus = null; // network error: retry
    }
  }
  throw new ProviderBindingError(lastStatus);
}
