import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer, type Plugin } from 'vite';
import {
  acknowledgeAllAlerts,
  claimStaffPasscode,
  createStaffAlert,
  getAlertSettings,
  getAllMenuStates,
  getOrderByCode,
  getOrderByPaymentReference,
  getReservationByCode,
  getReservationByPaymentReference,
  getStaffAuthRecord,
  insertCateringInquiry,
  insertOrder,
  insertReservation,
  listAllCateringInquiries,
  listAllOrders,
  listAllReservations,
  listOutboundNotifications,
  listStaffAlerts,
  updateAlertSettings,
  updateCateringStatus,
  updateMenuState,
  updateOrderStatus,
  updateReservationRecord,
} from './server/db.ts';
import {
  getChannelStatus,
  getRestaurantWhatsAppPhone,
  normalizeNigerianPhone,
  notifyOrderCreated,
  notifyOrderStatusChanged,
  notifyPaymentConfirmed,
  notifyReservationCreated,
  notifyReservationStatusChanged,
  sendTestKitchenAlert,
} from './server/notifications.ts';
import {
  getBankTransferDetails,
  initializePaystackTransaction,
  isPaystackConfigured,
  verifyPaystackTransaction,
  verifyPaystackWebhookSignature,
} from './server/payments.ts';
import {
  processIncomingWhatsAppWebhook,
  verifyMetaWebhookChallengeToken,
  verifyMetaWebhookSignature,
} from './server/whatsapp.ts';
import {
  CATERING_PACKAGES,
  DELIVERY_ZONES,
  MENU_ITEMS,
  RESTAURANT_INFO,
} from './src/data/embassyData.ts';
import type {
  CateringInquiryItem,
  CateringInquiryRecord,
  CateringInquiryStatus,
  DiningZone,
  FulfillmentType,
  KitchenOrderStatus,
  OrderRecord,
  PaymentMethod,
  ReservationRecord,
  ReservationStatus,
} from './src/types/canteen.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Session signing key (env or ephemeral per-process 32-byte random secret)
const SESSION_SIGNING_KEY = process.env.SESSION_SECRET
  ? Buffer.from(process.env.SESSION_SECRET, 'utf8')
  : crypto.randomBytes(32);

function generateCode(prefix: string): string {
  const randomDigits = Math.floor(100000 + Math.random() * 900000);
  return `${prefix}-${randomDigits}`;
}

function getTodayDateWat(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function hashPasscode(passcode: string, saltHex: string): string {
  return crypto.scryptSync(passcode, saltHex, 64).toString('hex');
}

function createStaffToken(): string {
  const payload = {
    role: 'staff',
    exp: Date.now() + 12 * 60 * 60 * 1000,
    jti: crypto.randomBytes(12).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyStaffToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(encoded)
    .digest('base64url');
  if (!constantTimeEquals(providedSig, expectedSig)) return false;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    return parsed.role === 'staff' && typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

function requireStaffAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Staff authentication required.' });
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!verifyStaffToken(token)) {
    return res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  }
  next();
}

function getAppBaseUrl(req: Request): string {
  const configured = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\/[a-zA-Z0-9.-]+(:\d+)?$/.test(configured)) {
    return configured;
  }
  const rawProto = req.headers['x-forwarded-proto'];
  const proto =
    rawProto === 'https' || rawProto === 'http'
      ? rawProto
      : req.protocol === 'https'
        ? 'https'
        : 'http';
  const rawHost = (req.headers['x-forwarded-host'] || req.headers.host || '')
    .toString()
    .split(',')[0]
    .trim();
  if (/^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(rawHost)) {
    return `${proto}://${rawHost}`;
  }
  return `http://localhost:${Number(process.env.PORT) || 3000}`;
}

function markOrderPaidByReference(reference: string, amountKobo: number, currency: string, orderCodeHint?: string) {
  if (currency.toUpperCase() !== 'NGN') {
    return { ok: false as const, status: 400, error: 'Unsupported payment currency.' };
  }
  const order =
    getOrderByPaymentReference(reference) || (orderCodeHint ? getOrderByCode(orderCodeHint) : undefined);
  if (!order) {
    return { ok: false as const, status: 404, error: 'Order matching payment reference was not found.' };
  }
  if (amountKobo < order.total * 100) {
    return { ok: false as const, status: 400, error: 'Verified payment amount is less than the order total.' };
  }
  if (order.paymentStatus !== 'paid') {
    const updated = updateOrderStatus(order.orderCode, {
      paymentStatus: 'paid',
      kitchenStatus: order.kitchenStatus === 'confirmed' ? 'preparing' : order.kitchenStatus,
    });
    createStaffAlert({
      eventType: 'payment_confirmed',
      referenceCode: order.orderCode,
      title: `Paystack Verified · ${order.orderCode}`,
      message: `${order.customerName} paid ₦${order.total.toLocaleString('en-NG')} via Paystack (${reference}).`,
      customerPhone: order.customerPhone,
    });
    if (updated) {
      void notifyPaymentConfirmed(updated).catch((err) =>
        console.error('Outbound payment notification error:', err)
      );
      return { ok: true as const, type: 'order' as const, order: updated };
    }
  }
  return { ok: true as const, type: 'order' as const, order };
}

function markReservationPaidByReference(
  reference: string,
  amountKobo: number,
  currency: string,
  bookingCodeHint?: string
) {
  if (currency.toUpperCase() !== 'NGN') {
    return { ok: false as const, status: 400, error: 'Unsupported payment currency.' };
  }
  const booking =
    getReservationByPaymentReference(reference) ||
    (bookingCodeHint ? getReservationByCode(bookingCodeHint) : undefined);
  if (!booking) {
    return { ok: false as const, status: 404, error: 'Reservation matching payment reference was not found.' };
  }
  if (amountKobo < booking.depositAmount * 100) {
    return { ok: false as const, status: 400, error: 'Verified payment amount is less than VIP deposit.' };
  }
  if (booking.paymentStatus !== 'paid') {
    const updated = updateReservationRecord(booking.bookingCode, {
      paymentStatus: 'paid',
      paymentReference: reference,
    });
    createStaffAlert({
      eventType: 'payment_confirmed',
      referenceCode: booking.bookingCode,
      title: `Paystack VIP Deposit Paid · ${booking.bookingCode}`,
      message: `${booking.guestName} paid ₦${booking.depositAmount.toLocaleString('en-NG')} VIP Lounge credit via Paystack.`,
      customerPhone: booking.guestPhone,
    });
    return { ok: true as const, type: 'reservation' as const, reservation: updated || booking };
  }
  return { ok: true as const, type: 'reservation' as const, reservation: booking };
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  // Raw-body webhook endpoints MUST be registered before express.json() for accurate HMAC verification
  app.post(
    '/api/payments/paystack-webhook',
    express.raw({ type: 'application/json', limit: '512kb' }),
    (req, res) => {
      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
      const signature =
        typeof req.headers['x-paystack-signature'] === 'string'
          ? req.headers['x-paystack-signature']
          : undefined;

      if (!verifyPaystackWebhookSignature(rawBody, signature)) {
        return res.status(401).json({ error: 'Invalid Paystack webhook signature.' });
      }

      let eventPayload: {
        event?: string;
        data?: {
          status?: string;
          reference?: string;
          amount?: number;
          currency?: string;
          metadata?: { type?: string; orderCode?: string; bookingCode?: string };
        };
      };
      try {
        eventPayload = JSON.parse(rawBody.toString('utf8'));
      } catch {
        return res.status(400).json({ error: 'Malformed webhook payload.' });
      }

      if (eventPayload.event === 'charge.success' && eventPayload.data?.status === 'success') {
        const ref = String(eventPayload.data.reference || '').trim();
        const amountKobo = Number(eventPayload.data.amount || 0);
        const currency = String(eventPayload.data.currency || 'NGN');
        const meta = eventPayload.data.metadata;

        if (ref) {
          const orderAttempt = markOrderPaidByReference(ref, amountKobo, currency, meta?.orderCode);
          if (!orderAttempt.ok && orderAttempt.status === 404) {
            markReservationPaidByReference(ref, amountKobo, currency, meta?.bookingCode);
          }
        }
      }

      return res.json({ received: true });
    }
  );

  app.get('/api/whatsapp/webhook', (req, res) => {
    const mode = req.query['hub.mode'];
    const token =
      typeof req.query['hub.verify_token'] === 'string' ? req.query['hub.verify_token'] : undefined;
    const challenge =
      typeof req.query['hub.challenge'] === 'string' ? req.query['hub.challenge'] : '';

    if (mode === 'subscribe' && verifyMetaWebhookChallengeToken(token) && challenge) {
      return res.status(200).type('text/plain').send(challenge);
    }
    return res.sendStatus(403);
  });

  app.post(
    '/api/whatsapp/webhook',
    express.raw({ type: 'application/json', limit: '512kb' }),
    async (req, res) => {
      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
      const signature =
        typeof req.headers['x-hub-signature-256'] === 'string'
          ? req.headers['x-hub-signature-256']
          : undefined;

      if (!verifyMetaWebhookSignature(rawBody, signature)) {
        return res.status(401).json({ error: 'Invalid WhatsApp webhook signature.' });
      }

      let payload: Record<string, unknown>;
      try {
        payload = JSON.parse(rawBody.toString('utf8')) as Record<string, unknown>;
      } catch {
        return res.status(400).json({ error: 'Malformed WhatsApp webhook payload.' });
      }

      try {
        await processIncomingWhatsAppWebhook(payload);
      } catch (err) {
        console.error('WhatsApp webhook processing error:', err);
      }

      return res.status(200).json({ received: true });
    }
  );

  app.use(express.json({ limit: '1mb' }));

  // Health Check
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      restaurant: RESTAURANT_INFO.name,
      city: 'Osogbo, Osun State',
      storage: 'sqlite',
      timestamp: new Date().toISOString(),
    });
  });

  // Live Menu & Availability (merged with SQLite menu_state, including add-on soups/proteins)
  app.get('/api/menu', (_req, res) => {
    const overrides = getAllMenuStates();
    const items = MENU_ITEMS.map((item) => {
      const ov = overrides[item.id];
      const syncedOptionGroups = item.optionGroups?.map((group) => ({
        ...group,
        choices: group.choices.map((choice) => {
          const choiceOv = overrides[choice.id];
          return {
            ...choice,
            priceDelta: choiceOv ? choiceOv.price : choice.priceDelta,
            available: choiceOv ? choiceOv.available : true,
          };
        }),
      }));
      return {
        ...item,
        price: ov ? ov.price : item.price,
        available: ov ? ov.available : true,
        ...(syncedOptionGroups ? { optionGroups: syncedOptionGroups } : {}),
      };
    });
    res.json({
      restaurant: RESTAURANT_INFO,
      items,
      deliveryZones: DELIVERY_ZONES,
    });
  });

  // Public Payment & WhatsApp Configuration (no secrets exposed)
  app.get('/api/payments/config', (_req, res) => {
    const channels = getChannelStatus();
    res.json({
      paystackConfigured: isPaystackConfigured(),
      whatsappConfigured: channels.whatsappConfigured,
      whatsappPhone: getRestaurantWhatsAppPhone(),
      bankDetails: getBankTransferDetails(),
    });
  });

  // Create Order & Initiate Payment
  app.post('/api/orders', async (req, res) => {
    try {
      const body = req.body as {
        customerName?: string;
        customerPhone?: string;
        customerEmail?: string;
        fulfillmentType?: FulfillmentType;
        deliveryZoneId?: string;
        deliveryAddress?: string;
        tableReservationCode?: string;
        paymentMethod?: PaymentMethod;
        usePaystack?: boolean;
        items?: {
          menuItemId: string;
          quantity: number;
          selectedOptionIds: { groupId: string; choiceId: string }[];
          specialNote?: string;
        }[];
      };

      const cleanName = body.customerName?.trim().slice(0, 100) || '';
      const rawPhone = body.customerPhone?.trim() || '';
      if (!cleanName || !rawPhone) {
        return res.status(400).json({ error: 'Customer name and phone number are required.' });
      }
      if (!normalizeNigerianPhone(rawPhone)) {
        return res.status(400).json({
          error: 'Please enter a valid Nigerian phone number (e.g. 0803 123 4567).',
        });
      }
      if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 50) {
        return res.status(400).json({ error: 'Your order bag is empty or exceeds the item limit.' });
      }

      const allowedFulfillment: FulfillmentType[] = ['delivery', 'pickup', 'dine-in'];
      const fulfillmentType: FulfillmentType = allowedFulfillment.includes(
        body.fulfillmentType as FulfillmentType
      )
        ? (body.fulfillmentType as FulfillmentType)
        : 'pickup';
      if (fulfillmentType === 'delivery' && !body.deliveryAddress?.trim()) {
        return res.status(400).json({ error: 'Please provide an Osogbo delivery address.' });
      }

      const allowedPaymentMethods: PaymentMethod[] = ['card', 'transfer', 'ussd', 'cod'];
      const paymentMethod: PaymentMethod = allowedPaymentMethods.includes(
        body.paymentMethod as PaymentMethod
      )
        ? (body.paymentMethod as PaymentMethod)
        : 'cod';

      const paystackLive = isPaystackConfigured();
      const bankDetails = getBankTransferDetails();

      if (paymentMethod === 'card' && !paystackLive) {
        return res.status(400).json({
          error:
            'Online card checkout is awaiting Paystack setup. Please choose Pay on Delivery or order via WhatsApp.',
        });
      }
      if ((paymentMethod === 'transfer' || paymentMethod === 'ussd') && !paystackLive && !bankDetails.configured) {
        return res.status(400).json({
          error:
            'Bank transfer account details are not yet configured. Please choose Pay on Delivery or order via WhatsApp.',
        });
      }

      const menuStates = getAllMenuStates();

      // Server-side authoritative pricing & availability calculation
      let subtotal = 0;
      const verifiedItems: OrderRecord['items'] = [];

      for (const reqItem of body.items) {
        const menuEntry = MENU_ITEMS.find((m) => m.id === reqItem.menuItemId);
        if (!menuEntry) {
          return res.status(400).json({ error: `Unknown menu item: ${reqItem.menuItemId}` });
        }
        const liveState = menuStates[menuEntry.id];
        if (liveState && !liveState.available) {
          return res.status(400).json({
            error: `"${menuEntry.name}" is currently marked Sold Out by the kitchen today.`,
          });
        }

        const qty = Math.max(1, Math.min(30, Math.floor(Number(reqItem.quantity) || 1)));
        let unitPrice = liveState ? liveState.price : menuEntry.price;
        const resolvedOptions: OrderRecord['items'][number]['selectedOptions'] = [];
        const seenOptionKeys = new Set<string>();
        const singleChoiceGroupSeen = new Set<string>();

        if (Array.isArray(reqItem.selectedOptionIds) && menuEntry.optionGroups) {
          for (const sel of reqItem.selectedOptionIds) {
            if (!sel || typeof sel.groupId !== 'string' || typeof sel.choiceId !== 'string') continue;
            const optKey = `${sel.groupId}:${sel.choiceId}`;
            if (seenOptionKeys.has(optKey)) continue;

            const group = menuEntry.optionGroups.find((g) => g.id === sel.groupId);
            const choice = group?.choices.find((c) => c.id === sel.choiceId);
            if (!group || !choice) continue;

            if (!group.multiSelect) {
              if (singleChoiceGroupSeen.has(group.id)) continue;
              singleChoiceGroupSeen.add(group.id);
            }
            seenOptionKeys.add(optKey);

            const choiceState = menuStates[choice.id];
            if (choiceState && !choiceState.available) {
              return res.status(400).json({
                error: `Selected add-on "${choice.label}" is currently sold out today.`,
              });
            }

            const liveDelta = choiceState ? choiceState.price : choice.priceDelta;
            unitPrice += liveDelta;
            resolvedOptions.push({
              groupId: group.id,
              groupTitle: group.title,
              choiceId: choice.id,
              choiceLabel: choice.label,
              priceDelta: liveDelta,
            });
          }
        }

        unitPrice = Math.max(0, unitPrice);
        subtotal += unitPrice * qty;
        verifiedItems.push({
          id: menuEntry.id,
          name: menuEntry.name,
          quantity: qty,
          unitPrice,
          selectedOptions: resolvedOptions,
          specialNote: typeof reqItem.specialNote === 'string' ? reqItem.specialNote.trim().slice(0, 180) : undefined,
        });
      }

      let deliveryFee = 0;
      let resolvedZoneId: string | undefined;
      if (fulfillmentType === 'delivery') {
        const zone = DELIVERY_ZONES.find((z) => z.id === body.deliveryZoneId) || DELIVERY_ZONES[0];
        resolvedZoneId = zone.id;
        deliveryFee = subtotal >= RESTAURANT_INFO.freeDeliveryThreshold ? 0 : zone.fee;
      }

      const serviceFee = Math.round(subtotal * RESTAURANT_INFO.serviceFeeRate);
      const total = subtotal + deliveryFee + serviceFee;

      const orderCode = generateCode('EMB-ORD');
      const paymentReference = generateCode('PAY');
      const shouldInitPaystack =
        paystackLive &&
        (paymentMethod === 'card' ||
          ((paymentMethod === 'transfer' || paymentMethod === 'ussd') && !bankDetails.configured) ||
          body.usePaystack === true);

      const paymentStatus: OrderRecord['paymentStatus'] =
        paymentMethod === 'cod' ? 'pay_on_arrival' : 'pending_transfer';

      const order: OrderRecord = {
        orderCode,
        createdAt: new Date().toISOString(),
        customerName: cleanName,
        customerPhone: rawPhone.slice(0, 32),
        customerEmail: body.customerEmail?.trim().slice(0, 140),
        fulfillmentType,
        deliveryZoneId: resolvedZoneId,
        deliveryAddress: body.deliveryAddress?.trim().slice(0, 240),
        tableReservationCode: body.tableReservationCode?.trim().slice(0, 32),
        items: verifiedItems,
        subtotal,
        deliveryFee,
        serviceFee,
        total,
        paymentMethod,
        paymentStatus,
        paymentReference,
        kitchenStatus: paymentMethod === 'cod' ? 'preparing' : 'confirmed',
      };

      insertOrder(order);

      const summaryNames = verifiedItems.map((i) => `${i.quantity}× ${i.name}`).join(', ');
      createStaffAlert({
        eventType: 'new_order',
        referenceCode: order.orderCode,
        title: `New ${fulfillmentType.toUpperCase()} Order · ${order.orderCode}`,
        message: `${order.customerName} ordered ${summaryNames} (₦${order.total.toLocaleString('en-NG')})`,
        customerPhone: order.customerPhone,
      });

      void notifyOrderCreated(order).catch((err) =>
        console.error('Outbound order notification error:', err)
      );

      if (shouldInitPaystack) {
        const callbackUrl = `${getAppBaseUrl(req)}/?paystack_ref=${encodeURIComponent(paymentReference)}`;
        const channels: ('card' | 'bank' | 'ussd' | 'bank_transfer')[] =
          paymentMethod === 'ussd'
            ? ['ussd']
            : paymentMethod === 'transfer'
              ? ['bank_transfer', 'bank']
              : ['card', 'bank_transfer', 'ussd', 'bank'];

        const initResult = await initializePaystackTransaction({
          email: order.customerEmail || '',
          amountNaira: order.total,
          reference: paymentReference,
          callbackUrl,
          channels,
          metadata: {
            type: 'order',
            orderCode: order.orderCode,
            customerName: order.customerName,
          },
        });

        return res.status(201).json({
          order,
          paystackConfigured: true,
          authorizationUrl: initResult.ok ? initResult.authorizationUrl : undefined,
          paystackError: initResult.ok ? undefined : initResult.error,
        });
      }

      return res.status(201).json({ order, paystackConfigured: paystackLive });
    } catch (err) {
      console.error('Order creation error:', err);
      return res.status(500).json({ error: 'Unable to process order right now.' });
    }
  });

  // Verify Paystack Transaction by Reference
  app.post('/api/payments/verify', async (req, res) => {
    const rawRef =
      typeof req.body?.reference === 'string'
        ? req.body.reference
        : typeof req.body?.trxref === 'string'
          ? req.body.trxref
          : '';
    const reference = rawRef.trim();
    if (!reference) {
      return res.status(400).json({ verified: false, error: 'Payment reference is required.' });
    }
    if (!isPaystackConfigured()) {
      return res.status(400).json({
        verified: false,
        error: 'Paystack live verification is not configured on the server yet.',
      });
    }

    const result = await verifyPaystackTransaction(reference);
    if (!result.verified) {
      return res.status(400).json({
        verified: false,
        error: result.error || 'Paystack transaction could not be verified.',
      });
    }

    const meta = (result.metadata || {}) as { orderCode?: string; bookingCode?: string };
    const orderOutcome = markOrderPaidByReference(
      result.reference || reference,
      result.amountKobo || 0,
      result.currency || 'NGN',
      meta.orderCode
    );
    if (orderOutcome.ok) {
      return res.json({ verified: true, type: 'order', order: orderOutcome.order });
    }
    if (orderOutcome.status !== 404) {
      return res.status(orderOutcome.status).json({ verified: false, error: orderOutcome.error });
    }

    const resOutcome = markReservationPaidByReference(
      result.reference || reference,
      result.amountKobo || 0,
      result.currency || 'NGN',
      meta.bookingCode
    );
    if (resOutcome.ok) {
      return res.json({ verified: true, type: 'reservation', reservation: resOutcome.reservation });
    }
    return res.status(resOutcome.status).json({ verified: false, error: resOutcome.error });
  });

  // Notify Kitchen Staff That Customer Sent Direct Bank Transfer (requires Staff Portal or Paystack verification to mark paid)
  app.post('/api/payments/confirm', (req, res) => {
    if (isPaystackConfigured()) {
      return res.status(400).json({
        error: 'Online payments are verified automatically by Paystack or confirmed by staff in the Kitchen Portal.',
      });
    }
    const bankDetails = getBankTransferDetails();
    if (!bankDetails.configured) {
      return res.status(400).json({
        error: 'Direct bank transfer settlement account is not configured yet.',
      });
    }

    const { type, code } = req.body as { type?: 'order' | 'reservation'; code?: string };
    const cleanCode = typeof code === 'string' ? code.trim().toUpperCase() : '';
    if (!cleanCode || !/^[A-Z0-9-]{4,32}$/.test(cleanCode)) {
      return res.status(400).json({ error: 'Valid reference code is required.' });
    }

    if (type === 'reservation') {
      const booking = getReservationByCode(cleanCode);
      if (!booking) {
        return res.status(404).json({ error: 'Reservation not found.' });
      }
      createStaffAlert({
        eventType: 'payment_confirmed',
        referenceCode: booking.bookingCode,
        title: `VIP Transfer Claimed · Verify Credit · ${booking.bookingCode}`,
        message: `${booking.guestName} reported sending ₦${booking.depositAmount.toLocaleString('en-NG')} VIP credit. Verify bank alert and mark Paid in Reservations.`,
        customerPhone: booking.guestPhone,
      });
      return res.json({ reservation: booking, pendingStaffVerification: true });
    }

    const order = getOrderByCode(cleanCode);
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    createStaffAlert({
      eventType: 'payment_confirmed',
      referenceCode: order.orderCode,
      title: `Transfer Claimed · Verify Credit · ${order.orderCode}`,
      message: `${order.customerName} reported transferring ₦${order.total.toLocaleString('en-NG')} (${order.paymentReference}). Verify bank alert and confirm in Kitchen Queue.`,
      customerPhone: order.customerPhone,
    });
    return res.json({ order, pendingStaffVerification: true });
  });

  // Lookup Order Status (customer tracking)
  app.get('/api/orders/:code', (req, res) => {
    const cleanCode = String(req.params.code || '').trim().toUpperCase();
    if (!/^[A-Z0-9-]{4,32}$/.test(cleanCode)) {
      return res.status(400).json({ error: 'Invalid order code format.' });
    }
    const order = getOrderByCode(cleanCode);
    if (!order) {
      return res.status(404).json({ error: 'Order code not found.' });
    }
    return res.json({ order });
  });

  // Create Reservation
  app.post('/api/reservations', async (req, res) => {
    try {
      const body = req.body as {
        guestName?: string;
        guestPhone?: string;
        guestEmail?: string;
        date?: string;
        timeSlot?: string;
        partySize?: number;
        zone?: DiningZone;
        occasion?: string;
        specialRequests?: string;
        payVipDepositNow?: boolean;
      };

      const cleanGuestName = body.guestName?.trim().slice(0, 100) || '';
      const rawGuestPhone = body.guestPhone?.trim() || '';
      if (!cleanGuestName || !rawGuestPhone || !body.date || !body.timeSlot) {
        return res.status(400).json({
          error: 'Guest name, phone number, date, and preferred time slot are required.',
        });
      }
      if (!normalizeNigerianPhone(rawGuestPhone)) {
        return res.status(400).json({
          error: 'Please enter a valid Nigerian phone number (e.g. 0803 123 4567).',
        });
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(body.date) || body.date < getTodayDateWat()) {
        return res.status(400).json({
          error: 'Please choose today or a future date for your table reservation.',
        });
      }

      const allowedZones: DiningZone[] = ['main-hall', 'vip-lounge', 'family-booth'];
      const zone: DiningZone = allowedZones.includes(body.zone as DiningZone)
        ? (body.zone as DiningZone)
        : 'main-hall';
      const partySize = Math.max(1, Math.min(20, Math.floor(Number(body.partySize) || 2)));
      const depositRequired = zone === 'vip-lounge';
      const bookingCode = generateCode('EMB-RES');
      const paystackLive = isPaystackConfigured();
      const wantsVipDeposit = depositRequired && Boolean(body.payVipDepositNow);
      const vipPaymentReference = wantsVipDeposit && paystackLive ? generateCode('PAY-VIP') : undefined;

      const reservation: ReservationRecord = {
        bookingCode,
        createdAt: new Date().toISOString(),
        guestName: cleanGuestName,
        guestPhone: rawGuestPhone.slice(0, 32),
        guestEmail: body.guestEmail?.trim().slice(0, 140) || '',
        date: body.date,
        timeSlot: String(body.timeSlot).trim().slice(0, 24),
        partySize,
        zone,
        occasion: body.occasion?.trim().slice(0, 80),
        specialRequests: body.specialRequests?.trim().slice(0, 300),
        depositRequired,
        depositAmount: depositRequired ? RESTAURANT_INFO.vipDepositAmount : 0,
        paymentStatus: 'none',
        paymentReference: vipPaymentReference,
        status: 'confirmed',
      };

      insertReservation(reservation);
      createStaffAlert({
        eventType: 'new_reservation',
        referenceCode: reservation.bookingCode,
        title: `New Table Booking · ${reservation.bookingCode}`,
        message: `${reservation.guestName} (${reservation.partySize} guests · ${reservation.zone.replace('-', ' ')}) on ${reservation.date} at ${reservation.timeSlot}`,
        customerPhone: reservation.guestPhone,
      });

      void notifyReservationCreated(reservation).catch((err) =>
        console.error('Outbound reservation notification error:', err)
      );

      if (wantsVipDeposit && paystackLive && vipPaymentReference) {
        const callbackUrl = `${getAppBaseUrl(req)}/?paystack_ref=${encodeURIComponent(vipPaymentReference)}`;
        const initResult = await initializePaystackTransaction({
          email: reservation.guestEmail || '',
          amountNaira: reservation.depositAmount,
          reference: vipPaymentReference,
          callbackUrl,
          metadata: {
            type: 'reservation',
            bookingCode: reservation.bookingCode,
            guestName: reservation.guestName,
          },
        });

        return res.status(201).json({
          reservation,
          paystackConfigured: true,
          authorizationUrl: initResult.ok ? initResult.authorizationUrl : undefined,
          paystackError: initResult.ok ? undefined : initResult.error,
        });
      }

      return res.status(201).json({ reservation, paystackConfigured: paystackLive });
    } catch (err) {
      console.error('Reservation error:', err);
      return res.status(500).json({ error: 'Unable to save reservation right now.' });
    }
  });

  // Lookup Reservation by Booking Code
  app.get('/api/reservations/:code', (req, res) => {
    const cleanCode = String(req.params.code || '').trim().toUpperCase();
    if (!/^[A-Z0-9-]{4,32}$/.test(cleanCode)) {
      return res.status(400).json({ error: 'Invalid booking code format.' });
    }
    const reservation = getReservationByCode(cleanCode);
    if (!reservation) {
      return res.status(404).json({ error: 'No reservation matched that booking code.' });
    }
    return res.json({ reservation });
  });

  // Guest Self-Cancel Reservation
  app.patch('/api/reservations/:code', (req, res) => {
    const reservation = getReservationByCode(req.params.code);
    if (!reservation) {
      return res.status(404).json({ error: 'Reservation not found.' });
    }
    if (req.body?.status === 'cancelled') {
      const updated = updateReservationRecord(reservation.bookingCode, { status: 'cancelled' });
      if (updated && reservation.status !== 'cancelled') {
        void notifyReservationStatusChanged(updated).catch((err) =>
          console.error('Outbound reservation cancel notification error:', err)
        );
      }
      return res.json({ reservation: updated });
    }
    return res.json({ reservation });
  });

  // Create Office / Event Catering Quote Request
  app.post('/api/catering', (req, res) => {
    try {
      const body = req.body as {
        organizationName?: string;
        contactName?: string;
        contactPhone?: string;
        contactEmail?: string;
        eventType?: string;
        eventDate?: string;
        serviceTime?: string;
        guestCount?: number;
        fulfillmentMode?: 'delivery' | 'pickup';
        venueAddress?: string;
        notes?: string;
        items?: { packageId: string; quantity: number }[];
      };

      if (!body.contactName?.trim() || !body.contactPhone?.trim() || !body.eventDate) {
        return res.status(400).json({
          error: 'Contact name, Nigerian phone number, and event date are required.',
        });
      }
      if (!normalizeNigerianPhone(body.contactPhone)) {
        return res.status(400).json({
          error: 'Please enter a valid Nigerian phone number (e.g. 0803 123 4567).',
        });
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(body.eventDate) || body.eventDate < getTodayDateWat()) {
        return res.status(400).json({
          error: 'Please select today or a future event date for catering.',
        });
      }
      if (!Array.isArray(body.items) || body.items.length === 0) {
        return res.status(400).json({
          error: 'Select at least one catering cooler, tray, or office lunch pack.',
        });
      }

      const fulfillmentMode = body.fulfillmentMode === 'pickup' ? 'pickup' : 'delivery';
      if (fulfillmentMode === 'delivery' && !body.venueAddress?.trim()) {
        return res.status(400).json({
          error: 'Please enter the Osogbo delivery address or office/hospital wing.',
        });
      }

      const verifiedItems: CateringInquiryItem[] = [];
      let estimatedTotal = 0;

      for (const reqLine of body.items) {
        const pkg = CATERING_PACKAGES.find((p) => p.id === reqLine.packageId);
        if (!pkg) {
          return res.status(400).json({ error: `Unknown catering package: ${reqLine.packageId}` });
        }
        const qty = Math.max(pkg.minUnits, Math.min(500, Math.floor(Number(reqLine.quantity) || 0)));
        verifiedItems.push({
          packageId: pkg.id,
          name: pkg.name,
          unitLabel: pkg.unitLabel,
          quantity: qty,
          unitPrice: pkg.pricePerUnit,
        });
        estimatedTotal += pkg.pricePerUnit * qty;
      }

      const inquiryCode = generateCode('EMB-CAT');
      const guestCount = Math.max(10, Math.min(2000, Math.floor(Number(body.guestCount) || 25)));
      const record: CateringInquiryRecord = {
        inquiryCode,
        createdAt: new Date().toISOString(),
        organizationName:
          (body.organizationName || '').trim().slice(0, 120) || body.contactName.trim().slice(0, 120),
        contactName: body.contactName.trim().slice(0, 100),
        contactPhone: body.contactPhone.trim().slice(0, 32),
        contactEmail: body.contactEmail?.trim().slice(0, 140),
        eventType: (body.eventType || 'Office / Group Lunch').trim().slice(0, 80),
        eventDate: body.eventDate.slice(0, 24),
        serviceTime: (body.serviceTime || '12:00 PM').trim().slice(0, 32),
        guestCount,
        fulfillmentMode,
        venueAddress: body.venueAddress?.trim().slice(0, 200),
        items: verifiedItems,
        estimatedTotal,
        notes: body.notes?.trim().slice(0, 400),
        status: 'pending',
      };

      insertCateringInquiry(record);
      createStaffAlert({
        eventType: 'new_catering',
        referenceCode: record.inquiryCode,
        title: `New Catering Quote · ${record.inquiryCode}`,
        message: `${record.organizationName} (${record.guestCount} guests · ${record.eventDate}) — Est. ₦${record.estimatedTotal.toLocaleString('en-NG')}`,
        customerPhone: record.contactPhone,
      });

      return res.status(201).json({ inquiry: record });
    } catch (err) {
      console.error('Catering quote error:', err);
      return res.status(500).json({ error: 'Unable to submit catering inquiry right now.' });
    }
  });

  // ========================
  // Staff Auth & Kitchen API
  // ========================

  app.get('/api/staff/auth-status', (_req, res) => {
    const envPasscode = (process.env.STAFF_PASSCODE || '').trim();
    if (envPasscode.length > 0) {
      return res.json({ needsSetup: false, mode: 'env' });
    }
    const dbAuth = getStaffAuthRecord();
    return res.json({
      needsSetup: !dbAuth,
      mode: dbAuth ? 'claimed' : 'setup',
    });
  });

  app.post('/api/staff/setup', (req, res) => {
    const envPasscode = (process.env.STAFF_PASSCODE || '').trim();
    if (envPasscode.length > 0) {
      return res.status(403).json({ error: 'Staff passcode is configured via server environment.' });
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (passcode.length < 4 || passcode.length > 64) {
      return res.status(400).json({ error: 'Choose a staff passcode between 4 and 64 characters.' });
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasscode(passcode, salt);
    const claimed = claimStaffPasscode(hash, salt);
    if (!claimed) {
      return res.status(409).json({ error: 'Staff passcode has already been claimed. Please sign in.' });
    }

    const token = createStaffToken();
    return res.status(201).json({ token });
  });

  app.post('/api/staff/login', (req, res) => {
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!passcode) {
      return res.status(400).json({ error: 'Please enter the staff passcode.' });
    }

    const envPasscode = (process.env.STAFF_PASSCODE || '').trim();
    if (envPasscode.length > 0) {
      if (!constantTimeEquals(passcode, envPasscode)) {
        return res.status(401).json({ error: 'Incorrect staff passcode.' });
      }
      return res.json({ token: createStaffToken() });
    }

    const dbAuth = getStaffAuthRecord();
    if (!dbAuth) {
      return res.status(400).json({ error: 'No staff passcode set yet. Complete initial setup first.' });
    }
    const candidateHash = hashPasscode(passcode, dbAuth.salt);
    if (!constantTimeEquals(candidateHash, dbAuth.passcodeHash)) {
      return res.status(401).json({ error: 'Incorrect staff passcode.' });
    }
    return res.json({ token: createStaffToken() });
  });

  app.get('/api/staff/dashboard', requireStaffAuth, (_req, res) => {
    const orders = listAllOrders();
    const reservations = listAllReservations();
    const cateringInquiries = listAllCateringInquiries();
    const menuStates = getAllMenuStates();
    const alerts = listStaffAlerts();
    const alertSettings = getAlertSettings();
    const outboundNotifications = listOutboundNotifications();
    const channelStatus = getChannelStatus();

    const menu = MENU_ITEMS.map((item) => {
      const ov = menuStates[item.id];
      return {
        id: item.id,
        name: item.name,
        categoryLabel: item.categoryLabel,
        price: ov ? ov.price : item.price,
        available: ov ? ov.available : true,
        updatedAt: ov?.updatedAt || null,
      };
    });

    res.json({
      orders,
      reservations,
      cateringInquiries,
      menu,
      alerts,
      alertSettings,
      outboundNotifications,
      channelStatus,
    });
  });

  app.patch('/api/staff/catering/:code', requireStaffAuth, (req, res) => {
    const { status } = req.body as { status?: CateringInquiryStatus };
    const allowed: CateringInquiryStatus[] = ['pending', 'quoted', 'confirmed', 'completed', 'cancelled'];
    if (!status || !allowed.includes(status)) {
      return res.status(400).json({ error: 'Invalid catering status.' });
    }
    const updated = updateCateringStatus(req.params.code, status);
    if (!updated) {
      return res.status(404).json({ error: 'Catering inquiry not found.' });
    }
    return res.json({ inquiry: updated });
  });

  app.patch('/api/staff/orders/:code', requireStaffAuth, (req, res) => {
    const { kitchenStatus, paymentStatus } = req.body as {
      kitchenStatus?: KitchenOrderStatus;
      paymentStatus?: OrderRecord['paymentStatus'];
    };
    const allowedKitchen: KitchenOrderStatus[] = [
      'confirmed',
      'preparing',
      'ready',
      'dispatched',
      'completed',
    ];
    const allowedPayment: OrderRecord['paymentStatus'][] = [
      'paid',
      'pending_transfer',
      'pay_on_arrival',
    ];

    if (kitchenStatus && !allowedKitchen.includes(kitchenStatus)) {
      return res.status(400).json({ error: 'Invalid kitchen status.' });
    }
    if (paymentStatus && !allowedPayment.includes(paymentStatus)) {
      return res.status(400).json({ error: 'Invalid payment status.' });
    }

    const existing = getOrderByCode(req.params.code);
    const updated = updateOrderStatus(req.params.code, { kitchenStatus, paymentStatus });
    if (!updated) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    if (kitchenStatus && existing && existing.kitchenStatus !== updated.kitchenStatus) {
      void notifyOrderStatusChanged(updated).catch((err) =>
        console.error('Outbound order status notification error:', err)
      );
    }
    return res.json({ order: updated });
  });

  app.patch('/api/staff/reservations/:code', requireStaffAuth, (req, res) => {
    const { status, paymentStatus } = req.body as {
      status?: ReservationStatus;
      paymentStatus?: ReservationRecord['paymentStatus'];
    };
    const allowedStatus: ReservationStatus[] = ['confirmed', 'seated', 'completed', 'cancelled'];
    if (status && !allowedStatus.includes(status)) {
      return res.status(400).json({ error: 'Invalid reservation status.' });
    }
    const existing = getReservationByCode(req.params.code);
    const updated = updateReservationRecord(req.params.code, { status, paymentStatus });
    if (!updated) {
      return res.status(404).json({ error: 'Reservation not found.' });
    }
    if (status && existing && existing.status !== updated.status) {
      void notifyReservationStatusChanged(updated).catch((err) =>
        console.error('Outbound reservation status notification error:', err)
      );
    }
    return res.json({ reservation: updated });
  });

  app.patch('/api/staff/menu/:id', requireStaffAuth, (req, res) => {
    const { available, price } = req.body as { available?: boolean; price?: number };
    const updated = updateMenuState(req.params.id, { available, price });
    if (!updated) {
      return res.status(404).json({ error: 'Menu item not found.' });
    }
    return res.json({ menuState: updated });
  });

  app.post('/api/staff/alerts/acknowledge', requireStaffAuth, (_req, res) => {
    acknowledgeAllAlerts();
    res.json({ ok: true });
  });

  app.post('/api/staff/alerts/test', requireStaffAuth, async (_req, res) => {
    await sendTestKitchenAlert();
    res.json({
      ok: true,
      outboundNotifications: listOutboundNotifications(),
      channelStatus: getChannelStatus(),
    });
  });

  app.put('/api/staff/settings', requireStaffAuth, (req, res) => {
    const {
      kitchenWhatsapp,
      kitchenEmail,
      soundEnabled,
      smsEnabled,
      whatsappEnabled,
      emailEnabled,
      notifyCustomerOnStatus,
    } = req.body as {
      kitchenWhatsapp?: string;
      kitchenEmail?: string;
      soundEnabled?: boolean;
      smsEnabled?: boolean;
      whatsappEnabled?: boolean;
      emailEnabled?: boolean;
      notifyCustomerOnStatus?: boolean;
    };
    const current = getAlertSettings();
    const updated = updateAlertSettings({
      kitchenWhatsapp:
        typeof kitchenWhatsapp === 'string' && kitchenWhatsapp.trim()
          ? kitchenWhatsapp.trim().slice(0, 32)
          : current.kitchenWhatsapp,
      kitchenEmail:
        typeof kitchenEmail === 'string' && kitchenEmail.trim()
          ? kitchenEmail.trim().slice(0, 120)
          : current.kitchenEmail,
      soundEnabled: typeof soundEnabled === 'boolean' ? soundEnabled : current.soundEnabled,
      smsEnabled: typeof smsEnabled === 'boolean' ? smsEnabled : current.smsEnabled,
      whatsappEnabled:
        typeof whatsappEnabled === 'boolean' ? whatsappEnabled : current.whatsappEnabled,
      emailEnabled: typeof emailEnabled === 'boolean' ? emailEnabled : current.emailEnabled,
      notifyCustomerOnStatus:
        typeof notifyCustomerOnStatus === 'boolean'
          ? notifyCustomerOnStatus
          : current.notifyCustomerOnStatus,
    });
    res.json({ alertSettings: updated });
  });

  // Serve Service Worker explicitly with strict JS MIME type in dev & production
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.join(__dirname, 'dist'));
  app.get('/sw.js', (_req, res) => {
    const publicSw = path.join(__dirname, 'public', 'sw.js');
    const distSw = path.join(__dirname, 'dist', 'sw.js');
    const swPath = isProd && fs.existsSync(distSw) ? distSw : publicSw;
    if (!fs.existsSync(swPath)) {
      return res.status(404).end();
    }
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Service-Worker-Allowed', '/');
    res.setHeader('Cache-Control', 'no-cache');
    return res.sendFile(swPath);
  });

  const httpServer = http.createServer(app);

  // Vite middleware in dev, static serving in production
  if (!isProd) {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    let resolvedHmrDisabled = hmrDisabled;
    const disableHmrClientWsPlugin: Plugin = {
      name: 'disable-hmr-client-ws',
      enforce: 'post',
      configResolved(resolvedConfig) {
        resolvedHmrDisabled = resolvedConfig.server.hmr === false;
      },
      transform(code, id) {
        if (resolvedHmrDisabled && id.replace(/\\/g, '/').endsWith('/vite/dist/client/client.mjs')) {
          return code.replace(
            /const transport = normalizeModuleRunnerTransport\(\(\(\) => \{[\s\S]*?\}\)\(\)\);/,
            'const transport = normalizeModuleRunnerTransport({ connect() {}, disconnect() {}, send() {} });'
          );
        }
      },
    };

    const vite = await createViteServer({
      plugins: [disableHmrClientWsPlugin],
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Embassy Food Canteen server listening on http://localhost:${port}`);
  });
}

startServer();
