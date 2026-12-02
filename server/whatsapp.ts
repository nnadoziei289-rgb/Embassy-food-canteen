import crypto from 'crypto';
import { MENU_ITEMS, RESTAURANT_INFO } from '../src/data/embassyData.ts';
import {
  createStaffAlert,
  getOrderByCode,
  getReservationByCode,
  insertOutboundNotification,
} from './db.ts';
import { normalizeNigerianPhone, sendWhatsAppMessage } from './notifications.ts';

export function verifyMetaWebhookChallengeToken(providedToken?: string): boolean {
  const expected = (process.env.WHATSAPP_VERIFY_TOKEN || '').trim();
  if (!expected || !providedToken) return false;
  const bufExpected = Buffer.from(expected, 'utf8');
  const bufProvided = Buffer.from(providedToken.trim(), 'utf8');
  if (bufExpected.length !== bufProvided.length) return false;
  return crypto.timingSafeEqual(bufExpected, bufProvided);
}

export function verifyMetaWebhookSignature(
  rawBody: Buffer,
  signatureHeader?: string
): boolean {
  const appSecret = (process.env.WHATSAPP_APP_SECRET || '').trim();
  if (!appSecret || !signatureHeader || !signatureHeader.startsWith('sha256=')) return false;

  const expected = `sha256=${crypto
    .createHmac('sha256', appSecret)
    .update(rawBody)
    .digest('hex')}`;

  const bufExpected = Buffer.from(expected, 'utf8');
  const bufProvided = Buffer.from(signatureHeader.trim().toLowerCase(), 'utf8');
  if (bufExpected.length !== bufProvided.length) return false;
  return crypto.timingSafeEqual(bufExpected, bufProvided);
}

function buildWhatsAppAutoReply(incomingText: string): { replyText: string; referenceCode: string } {
  const upper = incomingText.toUpperCase();

  const orderMatch = upper.match(/\bEMB-ORD-\d{4,10}\b/);
  if (orderMatch) {
    const order = getOrderByCode(orderMatch[0]);
    if (order) {
      const itemsSummary = order.items.map((i) => `${i.quantity}x ${i.name}`).join(', ');
      return {
        referenceCode: order.orderCode,
        replyText:
          `Embassy Food Canteen (${order.orderCode}):\n` +
          `Kitchen Status: ${order.kitchenStatus.toUpperCase()}\n` +
          `Payment: ${order.paymentStatus.replace('_', ' ')}\n` +
          `Items: ${itemsSummary}\n` +
          `Total: ₦${order.total.toLocaleString('en-NG')}`,
      };
    }
    return {
      referenceCode: orderMatch[0],
      replyText: `We could not find order ${orderMatch[0]}. Please verify your EMB-ORD code or call ${RESTAURANT_INFO.phoneDisplay}.`,
    };
  }

  const resMatch = upper.match(/\bEMB-RES-\d{4,10}\b/);
  if (resMatch) {
    const booking = getReservationByCode(resMatch[0]);
    if (booking) {
      return {
        referenceCode: booking.bookingCode,
        replyText:
          `Embassy Food Canteen Reservation (${booking.bookingCode}):\n` +
          `Guest: ${booking.guestName} (${booking.partySize} guests)\n` +
          `When: ${booking.date} at ${booking.timeSlot}\n` +
          `Zone: ${booking.zone.replace('-', ' ').toUpperCase()}\n` +
          `Status: ${booking.status.toUpperCase()}`,
      };
    }
    return {
      referenceCode: resMatch[0],
      replyText: `No reservation matched ${resMatch[0]}. Call ${RESTAURANT_INFO.phoneDisplay} for assistance at No. 1 Jaleyemi Junction.`,
    };
  }

  if (/\b(MENU|PRICE|AMALA|JOLLOF|POUNDED|BOKOTO|FOOD)\b/.test(upper)) {
    const highlights = MENU_ITEMS.slice(0, 5)
      .map((m) => `• ${m.name} — ₦${m.price.toLocaleString('en-NG')}`)
      .join('\n');
    return {
      referenceCode: 'WA-MENU',
      replyText:
        `Embassy Food Canteen (No. 1 Jaleyemi Junction, Osogbo)\n` +
        `Open ${RESTAURANT_INFO.hours}\n\n` +
        `Today's Highlights:\n${highlights}\n\n` +
        `Reply with your EMB-ORD or EMB-RES code anytime to check live order/table status.`,
    };
  }

  return {
    referenceCode: 'WA-INQUIRY',
    replyText:
      `Welcome to Embassy Food Canteen, No. 1 Jaleyemi Junction, Osogbo (${RESTAURANT_INFO.hours}).\n` +
      `Reply with MENU for today's top dishes, or send your EMB-ORD / EMB-RES code for instant status updates.`,
  };
}

interface MetaWebhookBody {
  entry?: {
    changes?: {
      value?: {
        contacts?: { profile?: { name?: string }; wa_id?: string }[];
        messages?: {
          from?: string;
          id?: string;
          type?: string;
          text?: { body?: string };
        }[];
      };
    }[];
  }[];
}

export async function processIncomingWhatsAppWebhook(payload: MetaWebhookBody): Promise<number> {
  let processed = 0;

  for (const entry of payload.entry || []) {
    for (const change of entry.changes || []) {
      const value = change.value;
      const contacts = value?.contacts || [];
      for (const msg of value?.messages || []) {
        if (msg.type !== 'text' || !msg.from || !msg.text?.body) continue;

        const cleanFrom = normalizeNigerianPhone(msg.from) || msg.from.replace(/\D/g, '');
        if (!cleanFrom) continue;

        const senderName =
          contacts.find((c) => c.wa_id === msg.from)?.profile?.name || `+${cleanFrom}`;
        const bodyText = msg.text.body.trim().slice(0, 500);
        const { replyText, referenceCode } = buildWhatsAppAutoReply(bodyText);

        createStaffAlert({
          eventType: 'whatsapp_message',
          referenceCode,
          title: `WhatsApp Message · ${senderName}`,
          message: bodyText,
          customerPhone: `+${cleanFrom}`,
        });

        const sendResult = await sendWhatsAppMessage(cleanFrom, replyText);
        insertOutboundNotification({
          createdAt: new Date().toISOString(),
          channel: 'whatsapp',
          recipientRole: 'customer',
          recipientContact: `+${cleanFrom}`,
          referenceCode,
          eventType: 'whatsapp_auto_reply',
          messagePreview: replyText.slice(0, 180),
          status: sendResult.status,
          provider: 'WhatsApp Cloud',
          errorDetail: sendResult.errorDetail,
        });

        processed += 1;
      }
    }
  }

  return processed;
}
