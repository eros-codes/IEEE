import { Logger } from '@nestjs/common';

export interface GatewayRequest {
  amount: number; // Rials
  description: string;
  callbackUrl: string;
  mobile?: string;
  email?: string;
  orderId: string;
}
export interface GatewayStart {
  authority: string;
  payUrl: string;
}
export interface GatewayVerify {
  ok: boolean;
  alreadyVerified?: boolean;
  refId?: string;
  cardPan?: string;
  fee?: number;
  code: number;
  message?: string;
}
export interface PaymentGateway {
  readonly name: string;
  request(r: GatewayRequest): Promise<GatewayStart>;
  verify(amount: number, authority: string): Promise<GatewayVerify>;
}

/**
 * Zarinpal v4 JSON API. Amounts are Rials (the API default currency).
 * request → data.authority → user goes to /pg/StartPay/{authority} → back to callback_url?Authority=…&Status=OK|NOK
 * verify: code 100 = verified now, 101 = already verified earlier (both mean paid).
 */
export class ZarinpalGateway implements PaymentGateway {
  readonly name = 'zarinpal';
  private readonly log = new Logger('Zarinpal');
  private readonly base: string;
  constructor(
    private merchantId: string,
    sandbox: boolean,
  ) {
    this.base = sandbox ? 'https://sandbox.zarinpal.com' : 'https://payment.zarinpal.com';
  }

  private async post(path: string, body: object) {
    const res = await fetch(`${this.base}/pg/v4/payment/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    const json = (await res.json().catch(() => ({}))) as { data?: Record<string, unknown> | []; errors?: { code?: number; message?: string } | [] };
    const data = Array.isArray(json.data) ? {} : (json.data ?? {});
    const errors = Array.isArray(json.errors) ? {} : (json.errors ?? {});
    return { data, errors };
  }

  async request(r: GatewayRequest): Promise<GatewayStart> {
    const { data, errors } = await this.post('request.json', {
      merchant_id: this.merchantId,
      amount: r.amount,
      currency: 'IRR',
      callback_url: r.callbackUrl,
      description: r.description,
      metadata: { ...(r.mobile ? { mobile: r.mobile } : {}), ...(r.email ? { email: r.email } : {}), order_id: r.orderId },
    });
    if (data.code !== 100 || typeof data.authority !== 'string') {
      this.log.warn(`request failed: ${JSON.stringify(errors)}`);
      throw new Error(`zarinpal request failed (${(errors as { code?: number }).code ?? data.code})`);
    }
    return { authority: data.authority, payUrl: `${this.base}/pg/StartPay/${data.authority}` };
  }

  async verify(amount: number, authority: string): Promise<GatewayVerify> {
    const { data, errors } = await this.post('verify.json', { merchant_id: this.merchantId, amount, authority });
    const code = Number(data.code ?? (errors as { code?: number }).code ?? -1);
    if (code === 100 || code === 101) {
      return {
        ok: true,
        alreadyVerified: code === 101,
        code,
        refId: String(data.ref_id),
        cardPan: typeof data.card_pan === 'string' ? data.card_pan : undefined,
        fee: typeof data.fee === 'number' ? data.fee : undefined,
      };
    }
    return { ok: false, code, message: (errors as { message?: string }).message };
  }
}

/**
 * Development gateway: "pays" on our own page (GET /api/payments/mock/:authority). Refused in production by env validation.
 * Tests drive it directly by calling the callback with Status=OK.
 */
export class MockGateway implements PaymentGateway {
  readonly name = 'mock';
  static failNextVerify = false;
  constructor(private apiUrl: string) {}
  async request(r: GatewayRequest): Promise<GatewayStart> {
    const authority = `MOCK${Date.now()}${Math.random().toString(36).slice(2, 10)}`.toUpperCase();
    MockGateway.amounts.set(authority, r.amount);
    return { authority, payUrl: `${this.apiUrl}/payments/mock/${authority}` };
  }
  static amounts = new Map<string, number>();
  async verify(amount: number, authority: string): Promise<GatewayVerify> {
    if (MockGateway.failNextVerify) {
      MockGateway.failNextVerify = false;
      return { ok: false, code: -51, message: 'mock: payment failed' };
    }
    const expected = MockGateway.amounts.get(authority);
    if (expected !== undefined && expected !== amount) return { ok: false, code: -50, message: 'mock: amount mismatch' };
    return { ok: true, code: 100, refId: `R${authority.slice(-8)}`, cardPan: '502229******5995', fee: Math.round(amount * 0.01) };
  }
}
