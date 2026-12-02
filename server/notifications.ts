import { RESTAURANT_INFO } from '../src/data/embassyData.ts';
import type {
  AlertSettings,
  NotificationChannelStatus,
  OrderRecord,
  OutboundNotification,
  ReservationRecord,
} from '../src/types/canteen.ts';
import { getAlertSettings, insertOutboundNotification } from './db.ts';

import { isPaystackConfigured } from './payments.ts';

const TERMII_SMS_ENDPOINT = 'https://v3.api.ng.termii.com/api/sms/send';
const WHATSAPP_GRAPH_BASE = 'https://graph.facebook.com/v21.0';
const RESEND_EMAIL_ENDPOINT = 'https://api.resend.com/emails';
const REQUEST_TIMEOUT_MS = 8000;

export function getRestaurantWhatsAppPhone(): string {
  const override = (process.env.WHATSAPP_BUSINESS_PHONE || '').trim();
  return override || RESTAURANT_INFO.phoneDisplay;
}

export function getChannelStatus(): NotificationChannelStatus {
  return {
    smsConfigured: Boolean((process.env.TERMII_API_KEY || '').trim()),
    whatsappConfigured: Boolean(
      (process.env.WHATSAPP_ACCESS_TOKEN || '').trim() &&
        (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim()
    ),
    whatsappWebhookConfigured: Boolean((process.env.WHATSAPP_VERIFY_TOKEN || '').trim()),
    emailConfigured: Boolean((process.env.RESEND_API_KEY || '').trim()),
    paystackConfigured: isPaystackConfigured(),
  };
}

export function normalizeNigerianPhone(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let digits = trimmed.replace(/\D/g, '');
  if (!digits) return null;

  if (digits.startsWith('0') && digits.length === 11) {
    digits = `234${digits.slice(1)}`;
  } else if (digits.length === 10 && /^[789]/.test(digits)) {
    digits = `234${digits}`;
  }

  if (digits.length < 11 || digits.length > 15) {
    return null;
  }
  return digits;
}

function isValidEmail(email?: string): email is string {
  if (!email) return false;
  const trimmed = email.trim();
  return trimmed.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatNairaPlain(amount: number): string {
  return `₦${amount.toLocaleString('en-NG')}`;
}

interface DispatchTarget {
  recipientRole: 'kitchen' | 'customer';
  phone?: string;
  email?: string;
  referenceCode: string;
  eventType: string;
  smsText: string;
  whatsappText: string;
  emailSubject: string;
  emailHtmlBody: string;
}

async function sendTermiiSms(
  toDigits: string,
  smsText: string
): Promise<{ status: OutboundNotification['status']; errorDetail?: string }> {
  const apiKey = (process.env.TERMII_API_KEY || '').trim();
  if (!apiKey) {
    return {
      status: 'skipped_unconfigured',
      errorDetail: 'Set TERMII_API_KEY in server secrets to send live Nigerian SMS.',
    };
  }

  const senderId = (process.env.TERMII_SENDER_ID || 'EmbassyFood').trim().slice(0, 11) || 'EmbassyFood';
  try {
    const res = await fetch(TERMII_SMS_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: toDigits,
        from: senderId,
        sms: smsText.slice(0, 320),
        type: 'plain',
        channel: 'generic',
        api_key: apiKey,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return {
        status: 'failed',
        errorDetail: `Termii HTTP ${res.status}${errText ? `: ${errText.slice(0, 140)}` : ''}`,
      };
    }
    return { status: 'sent' };
  } catch (err) {
    return {
      status: 'failed',
      errorDetail: err instanceof Error ? err.message.slice(0, 140) : 'Network error',
    };
  }
}

export async function sendWhatsAppMessage(
  toDigits: string,
  bodyText: string
): Promise<{ status: OutboundNotification['status']; errorDetail?: string }> {
  const accessToken = (process.env.WHATSAPP_ACCESS_TOKEN || '').trim();
  const phoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();

  if (!accessToken || !phoneNumberId) {
    return {
      status: 'skipped_unconfigured',
      errorDetail: 'Set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID in server secrets.',
    };
  }

  // Strictly confine phoneNumberId to digits so URL path cannot be manipulated
  if (!/^\d{5,25}$/.test(phoneNumberId)) {
    return {
      status: 'failed',
      errorDetail: 'Invalid WHATSAPP_PHONE_NUMBER_ID format.',
    };
  }

  try {
    const endpoint = `${WHATSAPP_GRAPH_BASE}/${phoneNumberId}/messages`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: toDigits,
        type: 'text',
        text: {
          preview_url: false,
          body: bodyText.slice(0, 1000),
        },
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return {
        status: 'failed',
        errorDetail: `WhatsApp HTTP ${res.status}${errText ? `: ${errText.slice(0, 140)}` : ''}`,
      };
    }
    return { status: 'sent' };
  } catch (err) {
    return {
      status: 'failed',
      errorDetail: err instanceof Error ? err.message.slice(0, 140) : 'Network error',
    };
  }
}

async function sendResendEmail(
  toEmail: string,
  subject: string,
  htmlBody: string
): Promise<{ status: OutboundNotification['status']; errorDetail?: string }> {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  if (!apiKey) {
    return {
      status: 'skipped_unconfigured',
      errorDetail: 'Set RESEND_API_KEY in server secrets to deliver email alerts.',
    };
  }

  const fromAddress =
    (process.env.RESEND_FROM_EMAIL || '').trim() ||
    'Embassy Food Canteen <orders@embassyfoodcanteen.ng>';

  try {
    const res = await fetch(RESEND_EMAIL_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [toEmail],
        subject: subject.slice(0, 180),
        html: htmlBody,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return {
        status: 'failed',
        errorDetail: `Resend HTTP ${res.status}${errText ? `: ${errText.slice(0, 140)}` : ''}`,
      };
    }
    return { status: 'sent' };
  } catch (err) {
    return {
      status: 'failed',
      errorDetail: err instanceof Error ? err.message.slice(0, 140) : 'Network error',
    };
  }
}

function buildEmailWrapper(title: string, bodyParagraphs: string[]): string {
  const rows = bodyParagraphs
    .map((p) => `<p style="margin:0 0 12px;color:#3E3530;font-size:14px;line-height:1.6;">${p}</p>`)
    .join('');

  return `
    <div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#FFFBF5;padding:24px;">
      <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E8DFD3;border-radius:10px;overflow:hidden;">
        <div style="background:#B81D2B;padding:18px 24px;color:#FFFFFF;">
          <div style="font-size:12px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.9;">Embassy Food Canteen · Osogbo</div>
          <h1 style="margin:6px 0 0;font-size:20px;font-weight:600;">${escapeHtml(title)}</h1>
        </div>
        <div style="padding:24px;">
          ${rows}
          <hr style="border:none;border-top:1px solid #EFE6DA;margin:20px 0;" />
          <p style="margin:0;color:#6E625A;font-size:12px;">
            ${escapeHtml(RESTAURANT_INFO.address)}<br />
            Direct Line: ${escapeHtml(RESTAURANT_INFO.phoneDisplay)}
          </p>
        </div>
      </div>
    </div>
  `.trim();
}

async function dispatchTarget(target: DispatchTarget, settings: AlertSettings): Promise<void> {
  const tasks: Promise<void>[] = [];
  const normalizedPhone = target.phone ? normalizeNigerianPhone(target.phone) : null;

  if (settings.smsEnabled && normalizedPhone) {
    tasks.push(
      sendTermiiSms(normalizedPhone, target.smsText).then((result) => {
        insertOutboundNotification({
          createdAt: new Date().toISOString(),
          channel: 'sms',
          recipientRole: target.recipientRole,
          recipientContact: `+${normalizedPhone}`,
          referenceCode: target.referenceCode,
          eventType: target.eventType,
          messagePreview: target.smsText.slice(0, 180),
          status: result.status,
          provider: 'Termii SMS',
          errorDetail: result.errorDetail,
        });
      })
    );
  }

  if (settings.whatsappEnabled && normalizedPhone) {
    tasks.push(
      sendWhatsAppMessage(normalizedPhone, target.whatsappText).then((result) => {
        insertOutboundNotification({
          createdAt: new Date().toISOString(),
          channel: 'whatsapp',
          recipientRole: target.recipientRole,
          recipientContact: `+${normalizedPhone}`,
          referenceCode: target.referenceCode,
          eventType: target.eventType,
          messagePreview: target.whatsappText.slice(0, 180),
          status: result.status,
          provider: 'WhatsApp Cloud',
          errorDetail: result.errorDetail,
        });
      })
    );
  }

  if (settings.emailEnabled && isValidEmail(target.email)) {
    const cleanEmail = target.email.trim();
    tasks.push(
      sendResendEmail(cleanEmail, target.emailSubject, target.emailHtmlBody).then((result) => {
        insertOutboundNotification({
          createdAt: new Date().toISOString(),
          channel: 'email',
          recipientRole: target.recipientRole,
          recipientContact: cleanEmail,
          referenceCode: target.referenceCode,
          eventType: target.eventType,
          messagePreview: target.emailSubject,
          status: result.status,
          provider: 'Resend Email',
          errorDetail: result.errorDetail,
        });
      })
    );
  }

  await Promise.allSettled(tasks);
}

export async function notifyOrderCreated(order: OrderRecord): Promise<void> {
  const settings = getAlertSettings();
  const itemSummary = order.items.map((i) => `${i.quantity}x ${i.name}`).join(', ');
  const fulfillmentLabel =
    order.fulfillmentType === 'delivery'
      ? `Delivery (${order.deliveryAddress || 'Osogbo'})`
      : order.fulfillmentType === 'dine-in'
        ? `Dine-In${order.tableReservationCode ? ` · Table ${order.tableReservationCode}` : ''}`
        : 'Counter Pickup (Jaleyemi)';

  const kitchenMsg =
    `NEW ORDER ${order.orderCode} (${formatNairaPlain(order.total)}): ` +
    `${order.customerName} (${order.customerPhone}). ` +
    `${fulfillmentLabel}. Items: ${itemSummary}. Payment: ${order.paymentStatus.replace('_', ' ')}.`;

  const customerSms =
    `Embassy Food Canteen: Order ${order.orderCode} (${formatNairaPlain(order.total)}) received! ` +
    `Status: ${order.kitchenStatus.toUpperCase()}. Items: ${itemSummary}. Track online with code ${order.orderCode}.`;

  await Promise.allSettled([
    dispatchTarget(
      {
        recipientRole: 'kitchen',
        phone: settings.kitchenWhatsapp,
        email: settings.kitchenEmail,
        referenceCode: order.orderCode,
        eventType: 'new_order',
        smsText: kitchenMsg,
        whatsappText: kitchenMsg,
        emailSubject: `New Kitchen Order ${order.orderCode} · ${formatNairaPlain(order.total)}`,
        emailHtmlBody: buildEmailWrapper(`New Order ${order.orderCode}`, [
          `<strong>Customer:</strong> ${escapeHtml(order.customerName)} (${escapeHtml(order.customerPhone)})`,
          `<strong>Fulfillment:</strong> ${escapeHtml(fulfillmentLabel)}`,
          `<strong>Items:</strong> ${escapeHtml(itemSummary)}`,
          `<strong>Total:</strong> ${escapeHtml(formatNairaPlain(order.total))} · <strong>Payment:</strong> ${escapeHtml(order.paymentStatus.replace('_', ' '))}`,
        ]),
      },
      settings
    ),
    dispatchTarget(
      {
        recipientRole: 'customer',
        phone: order.customerPhone,
        email: order.customerEmail,
        referenceCode: order.orderCode,
        eventType: 'order_confirmed',
        smsText: customerSms,
        whatsappText: customerSms,
        emailSubject: `Order Confirmed · ${order.orderCode} — Embassy Food Canteen`,
        emailHtmlBody: buildEmailWrapper(`Order ${order.orderCode} Confirmed`, [
          `Hello ${escapeHtml(order.customerName)}, thank you for ordering from Embassy Food Canteen, Osogbo.`,
          `<strong>Items:</strong> ${escapeHtml(itemSummary)}`,
          `<strong>Fulfillment:</strong> ${escapeHtml(fulfillmentLabel)}`,
          `<strong>Total:</strong> ${escapeHtml(formatNairaPlain(order.total))}`,
          `You can track live kitchen preparation anytime on our website using your order code <strong>${escapeHtml(order.orderCode)}</strong>.`,
        ]),
      },
      settings
    ),
  ]);
}

export async function notifyPaymentConfirmed(order: OrderRecord): Promise<void> {
  const settings = getAlertSettings();
  const kitchenMsg = `TRANSFER CONFIRMED ${order.orderCode}: ${order.customerName} confirmed ${formatNairaPlain(order.total)}. Proceed with kitchen prep.`;
  const customerMsg = `Embassy Food Canteen: Payment confirmed for ${order.orderCode} (${formatNairaPlain(order.total)}). Our Jaleyemi kitchen is preparing your meal.`;

  await Promise.allSettled([
    dispatchTarget(
      {
        recipientRole: 'kitchen',
        phone: settings.kitchenWhatsapp,
        email: settings.kitchenEmail,
        referenceCode: order.orderCode,
        eventType: 'payment_confirmed',
        smsText: kitchenMsg,
        whatsappText: kitchenMsg,
        emailSubject: `Payment Confirmed · Order ${order.orderCode}`,
        emailHtmlBody: buildEmailWrapper(`Payment Confirmed · ${order.orderCode}`, [
          `${escapeHtml(order.customerName)} (${escapeHtml(order.customerPhone)}) confirmed transfer of <strong>${escapeHtml(formatNairaPlain(order.total))}</strong>.`,
          `Current kitchen status: <strong>${escapeHtml(order.kitchenStatus.toUpperCase())}</strong>.`,
        ]),
      },
      settings
    ),
    dispatchTarget(
      {
        recipientRole: 'customer',
        phone: order.customerPhone,
        email: order.customerEmail,
        referenceCode: order.orderCode,
        eventType: 'payment_confirmed',
        smsText: customerMsg,
        whatsappText: customerMsg,
        emailSubject: `Payment Received · ${order.orderCode} — Embassy Food Canteen`,
        emailHtmlBody: buildEmailWrapper(`Payment Confirmed for ${order.orderCode}`, [
          `Hello ${escapeHtml(order.customerName)}, we have confirmed your payment of <strong>${escapeHtml(formatNairaPlain(order.total))}</strong>.`,
          `Our kitchen at No. 1 Jaleyemi Junction is preparing your meal now.`,
        ]),
      },
      settings
    ),
  ]);
}

export async function notifyOrderStatusChanged(order: OrderRecord): Promise<void> {
  const settings = getAlertSettings();
  if (!settings.notifyCustomerOnStatus) return;

  if (order.kitchenStatus !== 'ready' && order.kitchenStatus !== 'dispatched' && order.kitchenStatus !== 'completed') {
    return;
  }

  let statusMsg = '';
  let headline = '';
  if (order.kitchenStatus === 'ready') {
    headline = `Order ${order.orderCode} is Ready`;
    statusMsg =
      order.fulfillmentType === 'delivery'
        ? `Embassy Food Canteen: Your order ${order.orderCode} is freshly packed and awaiting dispatch rider from Jaleyemi Junction.`
        : `Embassy Food Canteen: Your order ${order.orderCode} is hot and ready for pickup/service at No. 1 Jaleyemi Junction, Osogbo!`;
  } else if (order.kitchenStatus === 'dispatched') {
    headline = `Order ${order.orderCode} is On the Way`;
    statusMsg = `Embassy Food Canteen: Your order ${order.orderCode} has been dispatched from Jaleyemi Junction and is heading to ${order.deliveryAddress || 'your Osogbo location'}.`;
  } else {
    headline = `Order ${order.orderCode} Completed`;
    statusMsg = `Embassy Food Canteen: Thank you for dining with us! Order ${order.orderCode} is complete. We look forward to serving you again in Osogbo.`;
  }

  await dispatchTarget(
    {
      recipientRole: 'customer',
      phone: order.customerPhone,
      email: order.customerEmail,
      referenceCode: order.orderCode,
      eventType: `order_${order.kitchenStatus}`,
      smsText: statusMsg,
      whatsappText: statusMsg,
      emailSubject: `${headline} — Embassy Food Canteen`,
      emailHtmlBody: buildEmailWrapper(headline, [
        `Hello ${escapeHtml(order.customerName)},`,
        escapeHtml(statusMsg),
      ]),
    },
    settings
  );
}

export async function notifyReservationCreated(reservation: ReservationRecord): Promise<void> {
  const settings = getAlertSettings();
  const zoneLabel = reservation.zone.replace('-', ' ').toUpperCase();
  const kitchenMsg =
    `NEW BOOKING ${reservation.bookingCode}: ${reservation.guestName} (${reservation.partySize} guests, ${zoneLabel}) ` +
    `for ${reservation.date} at ${reservation.timeSlot}. Tel: ${reservation.guestPhone}.`;
  const guestMsg =
    `Embassy Food Canteen: Table reservation ${reservation.bookingCode} confirmed for ${reservation.partySize} guests ` +
    `(${zoneLabel}) on ${reservation.date} at ${reservation.timeSlot}. Location: No. 1 Jaleyemi Junction, Osogbo.`;

  await Promise.allSettled([
    dispatchTarget(
      {
        recipientRole: 'kitchen',
        phone: settings.kitchenWhatsapp,
        email: settings.kitchenEmail,
        referenceCode: reservation.bookingCode,
        eventType: 'new_reservation',
        smsText: kitchenMsg,
        whatsappText: kitchenMsg,
        emailSubject: `New Table Booking ${reservation.bookingCode} · ${reservation.date} ${reservation.timeSlot}`,
        emailHtmlBody: buildEmailWrapper(`New Table Booking ${reservation.bookingCode}`, [
          `<strong>Guest:</strong> ${escapeHtml(reservation.guestName)} (${escapeHtml(reservation.guestPhone)})`,
          `<strong>Date & Time:</strong> ${escapeHtml(reservation.date)} at ${escapeHtml(reservation.timeSlot)}`,
          `<strong>Zone & Party:</strong> ${escapeHtml(zoneLabel)} · ${reservation.partySize} guests`,
          reservation.specialRequests
            ? `<strong>Notes:</strong> ${escapeHtml(reservation.specialRequests)}`
            : `<strong>Occasion:</strong> ${escapeHtml(reservation.occasion || 'Regular Dining')}`,
        ]),
      },
      settings
    ),
    dispatchTarget(
      {
        recipientRole: 'customer',
        phone: reservation.guestPhone,
        email: reservation.guestEmail,
        referenceCode: reservation.bookingCode,
        eventType: 'reservation_confirmed',
        smsText: guestMsg,
        whatsappText: guestMsg,
        emailSubject: `Table Confirmed · ${reservation.bookingCode} — Embassy Food Canteen`,
        emailHtmlBody: buildEmailWrapper(`Table Confirmed · ${reservation.bookingCode}`, [
          `Hello ${escapeHtml(reservation.guestName)}, your table at Embassy Food Canteen is reserved.`,
          `<strong>Date & Time:</strong> ${escapeHtml(reservation.date)} at ${escapeHtml(reservation.timeSlot)}`,
          `<strong>Seating Zone:</strong> ${escapeHtml(zoneLabel)} (${reservation.partySize} guests)`,
          `We hold reserved tables for 20 minutes. Quote booking code <strong>${escapeHtml(reservation.bookingCode)}</strong> at reception.`,
        ]),
      },
      settings
    ),
  ]);
}

export async function notifyReservationStatusChanged(reservation: ReservationRecord): Promise<void> {
  const settings = getAlertSettings();
  if (!settings.notifyCustomerOnStatus) return;

  if (reservation.status !== 'cancelled' && reservation.status !== 'seated') return;

  const text =
    reservation.status === 'cancelled'
      ? `Embassy Food Canteen: Your table reservation ${reservation.bookingCode} for ${reservation.date} at ${reservation.timeSlot} has been cancelled.`
      : `Embassy Food Canteen: Welcome! Your party for reservation ${reservation.bookingCode} is now seated. Enjoy your meal!`;

  await dispatchTarget(
    {
      recipientRole: 'customer',
      phone: reservation.guestPhone,
      email: reservation.guestEmail,
      referenceCode: reservation.bookingCode,
      eventType: `reservation_${reservation.status}`,
      smsText: text,
      whatsappText: text,
      emailSubject:
        reservation.status === 'cancelled'
          ? `Reservation Cancelled · ${reservation.bookingCode}`
          : `Welcome to Your Table · ${reservation.bookingCode}`,
      emailHtmlBody: buildEmailWrapper(
        reservation.status === 'cancelled'
          ? `Reservation Cancelled (${reservation.bookingCode})`
          : `Welcome · ${reservation.bookingCode}`,
        [escapeHtml(text)]
      ),
    },
    settings
  );
}

export async function sendTestKitchenAlert(): Promise<void> {
  const settings = getAlertSettings();
  const code = `TEST-${Math.floor(1000 + Math.random() * 9000)}`;
  const msg = `Embassy Food Canteen Test Alert (${code}): Outbound kitchen notifications are configured and active for No. 1 Jaleyemi Junction, Osogbo.`;

  await dispatchTarget(
    {
      recipientRole: 'kitchen',
      phone: settings.kitchenWhatsapp,
      email: settings.kitchenEmail,
      referenceCode: code,
      eventType: 'test_alert',
      smsText: msg,
      whatsappText: msg,
      emailSubject: `Test Kitchen Alert (${code}) — Embassy Food Canteen`,
      emailHtmlBody: buildEmailWrapper(`Test Kitchen Alert (${code})`, [
        `This is a verification message from your Embassy Food Canteen Staff Portal.`,
        `<strong>Kitchen SMS/WhatsApp Line:</strong> ${escapeHtml(settings.kitchenWhatsapp)}`,
        `<strong>Manager Email:</strong> ${escapeHtml(settings.kitchenEmail)}`,
      ]),
    },
    settings
  );
}
