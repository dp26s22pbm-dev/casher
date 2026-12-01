import Stripe from "stripe";

export type ChargeResult =
  | { ok: true; ref: string }
  | { ok: false; error: string };

export interface PaymentProvider {
  readonly name: "stripe" | "mock";
  /** Create a customer and a SetupIntent so the browser can save a card. */
  createSetup(email: string, existingCustomerId?: string | null): Promise<{ customerId: string; clientSecret: string | null }>;
  /** After the browser confirms the SetupIntent, read the saved card. */
  finalizeSetup(setupIntentId: string): Promise<{ paymentMethodId: string; brand: string; last4: string; customerId: string }>;
  /** Off-session charge of the saved card. */
  charge(args: { customerId: string; paymentMethodId: string; amountCents: number; description: string; idempotencyKey: string }): Promise<ChargeResult>;
}

/**
 * Accounts that saved a card while the mock provider was on hold a fake customer id
 * (`mock_cus_...`). Stripe would reject it, so only real ids (`cus_...`) are reused.
 */
export function reusableStripeCustomerId(id?: string | null): string | null {
  return id && id.startsWith("cus_") ? id : null;
}

class StripeProvider implements PaymentProvider {
  readonly name = "stripe" as const;
  private s: Stripe;
  constructor(key: string) {
    // fetch-based client: the default Node http client isn't guaranteed to work on Workers.
    this.s = new Stripe(key, { httpClient: Stripe.createFetchHttpClient() });
  }
  async createSetup(email: string, existing?: string | null) {
    const customerId = reusableStripeCustomerId(existing) ?? (await this.s.customers.create({ email })).id;
    const si = await this.s.setupIntents.create({
      customer: customerId,
      usage: "off_session",
      // Card only: automatic_payment_methods also enables Stripe Link ("Save my information...").
      allowed_payment_method_types: ["card"],
    });
    return { customerId, clientSecret: si.client_secret };
  }
  async finalizeSetup(setupIntentId: string) {
    const si = await this.s.setupIntents.retrieve(setupIntentId, { expand: ["payment_method"] });
    if (si.status !== "succeeded" || !si.payment_method || typeof si.payment_method === "string") {
      throw new Error("Card setup was not completed");
    }
    const pm = si.payment_method;
    return {
      paymentMethodId: pm.id,
      brand: pm.card?.brand ?? "card",
      last4: pm.card?.last4 ?? "0000",
      customerId: String(si.customer),
    };
  }
  async charge(a: Parameters<PaymentProvider["charge"]>[0]): Promise<ChargeResult> {
    try {
      const pi = await this.s.paymentIntents.create(
        {
          amount: a.amountCents,
          currency: "usd",
          customer: a.customerId,
          payment_method: a.paymentMethodId,
          off_session: true,
          confirm: true,
          description: a.description,
        },
        { idempotencyKey: a.idempotencyKey },
      );
      return pi.status === "succeeded" ? { ok: true, ref: pi.id } : { ok: false, error: `Payment status: ${pi.status}` };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : "Charge failed" };
    }
  }
}

/** Used when no Stripe key is configured. Never touches any real card. */
export class MockProvider implements PaymentProvider {
  readonly name = "mock" as const;
  async createSetup(_email: string, existing?: string | null) {
    return { customerId: existing ?? `mock_cus_${Date.now()}`, clientSecret: null };
  }
  async finalizeSetup() {
    return { paymentMethodId: "mock_pm", brand: "visa", last4: "4242", customerId: "mock_cus" };
  }
  async charge(a: Parameters<PaymentProvider["charge"]>[0]): Promise<ChargeResult> {
    return { ok: true, ref: `mock_pi_${a.idempotencyKey}` };
  }
}

let cached: PaymentProvider | null = null;
export function getPaymentProvider(): PaymentProvider {
  if (cached) return cached;
  const key = process.env.STRIPE_SECRET_KEY;
  cached = key ? new StripeProvider(key) : new MockProvider();
  return cached;
}
