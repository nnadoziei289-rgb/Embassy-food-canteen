import crypto from 'crypto';
import type { BankTransferDetails } from '../src/types/canteen.ts';

const PAYSTACK_API_BASE = 'https://api.paystack.co';
const REQUEST_TIMEOUT_MS = 8000;

export function isPaystackConfigured(): boolean {
  return Boolean((process.env.PAYSTACK_SECRET_KEY || '').trim());
}

export function getBankTransferDetails(): BankTransferDetails {
  const bankName = (process.env.BANK_NAME || '').trim();
  const accountName = (process.env.BANK_ACCOUNT_NAME || '').trim();
  const accountNumber = (process.env.BANK_ACCOUNT_NUMBER || '').trim();

  if (bankName && accountName && accountNumber) {
    return {
      bankName,
      accountName,
      accountNumber,
      configured: true,
    };
  }

  return {
    bankName: '',
    accountName: '',
    accountNumber: '',
    configured: false,
  };
}

export interface PaystackInitResult {
  ok: boolean;
  authorizationUrl?: string;
  accessCode?: string;
  reference?: string;
  error?: string;
}

export async function initializePaystackTransaction(params: {
  email: string;
  amountNaira: number;
  reference: string;
  callbackUrl: string;
  channels?: ('card' | 'bank' | 'ussd' | 'bank_transfer')[];
  metadata: Record<string, string | number>;
}): Promise<PaystackInitResult> {
  const secretKey = (process.env.PAYSTACK_SECRET_KEY || '').trim();
  if (!secretKey) {
    return { ok: false, error: 'Paystack secret key is not configured.' };
  }

  const safeEmail =
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(params.email.trim())
      ? params.email.trim()
      : `${params.reference.toLowerCase().replace(/[^a-z0-9-]/g, '')}@orders.embassyfoodcanteen.ng`;

  const amountKobo = Math.max(100, Math.round(params.amountNaira * 100));

  try {
    const res = await fetch(`${PAYSTACK_API_BASE}/transaction/initialize`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: safeEmail,
        amount: amountKobo,
        currency: 'NGN',
        reference: params.reference,
        callback_url: params.callbackUrl,
        channels: params.channels || ['card', 'bank_transfer', 'ussd', 'bank'],
        metadata: params.metadata,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    const data = (await res.json()) as {
      status?: boolean;
      message?: string;
      data?: {
        authorization_url?: string;
        access_code?: string;
        reference?: string;
      };
    };

    if (!res.ok || !data.status || !data.data?.authorization_url) {
      return {
        ok: false,
        error: data.message || `Paystack initialization failed (HTTP ${res.status}).`,
      };
    }

    return {
      ok: true,
      authorizationUrl: data.data.authorization_url,
      accessCode: data.data.access_code,
      reference: data.data.reference || params.reference,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach Paystack.',
    };
  }
}

export interface PaystackVerifyResult {
  verified: boolean;
  amountKobo?: number;
  currency?: string;
  channel?: string;
  reference?: string;
  metadata?: Record<string, unknown>;
  error?: string;
}

export async function verifyPaystackTransaction(reference: string): Promise<PaystackVerifyResult> {
  const secretKey = (process.env.PAYSTACK_SECRET_KEY || '').trim();
  if (!secretKey) {
    return { verified: false, error: 'Paystack secret key is not configured.' };
  }

  const cleanRef = reference.trim();
  if (!/^[A-Za-z0-9_-]{4,80}$/.test(cleanRef)) {
    return { verified: false, error: 'Invalid payment reference format.' };
  }

  try {
    const res = await fetch(`${PAYSTACK_API_BASE}/transaction/verify/${encodeURIComponent(cleanRef)}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${secretKey}`,
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    const payload = (await res.json()) as {
      status?: boolean;
      message?: string;
      data?: {
        status?: string;
        amount?: number;
        currency?: string;
        channel?: string;
        reference?: string;
        metadata?: Record<string, unknown>;
      };
    };

    if (!res.ok || !payload.status || !payload.data) {
      return {
        verified: false,
        error: payload.message || `Paystack verify returned HTTP ${res.status}.`,
      };
    }

    if (payload.data.status !== 'success') {
      return {
        verified: false,
        error: `Transaction status is "${payload.data.status || 'incomplete'}".`,
      };
    }

    return {
      verified: true,
      amountKobo: Number(payload.data.amount || 0),
      currency: payload.data.currency || 'NGN',
      channel: payload.data.channel,
      reference: payload.data.reference || cleanRef,
      metadata: payload.data.metadata,
    };
  } catch (err) {
    return {
      verified: false,
      error: err instanceof Error ? err.message : 'Network error verifying transaction.',
    };
  }
}

export function verifyPaystackWebhookSignature(
  rawBody: Buffer,
  signatureHeader?: string
): boolean {
  const secretKey = (process.env.PAYSTACK_SECRET_KEY || '').trim();
  if (!secretKey || !signatureHeader) return false;

  const expectedHex = crypto
    .createHmac('sha512', secretKey)
    .update(rawBody)
    .digest('hex');

  const bufExpected = Buffer.from(expectedHex, 'utf8');
  const bufProvided = Buffer.from(signatureHeader.trim().toLowerCase(), 'utf8');
  if (bufExpected.length !== bufProvided.length) return false;
  return crypto.timingSafeEqual(bufExpected, bufProvided);
}
