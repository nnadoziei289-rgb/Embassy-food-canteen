import fs from 'fs';
import { DatabaseSync } from 'node:sqlite';
import path from 'path';
import { fileURLToPath } from 'url';
import { MENU_ITEMS, RESTAURANT_INFO } from '../src/data/embassyData.ts';
import type {
  AlertSettings,
  CateringInquiryRecord,
  CateringInquiryStatus,
  DiningZone,
  FulfillmentType,
  KitchenOrderStatus,
  MenuStateOverride,
  OrderRecord,
  OutboundNotification,
  PaymentMethod,
  ReservationRecord,
  ReservationStatus,
  StaffAlert,
} from '../src/types/canteen.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dataDir = path.resolve(__dirname, '..', 'data');
fs.mkdirSync(dataDir, { recursive: true });

const dbPath = path.resolve(dataDir, 'embassy.db');
const db = new DatabaseSync(dbPath);

// Enable WAL mode for concurrent reads and reliable durability
db.exec('PRAGMA journal_mode = WAL;');

db.exec(`
  CREATE TABLE IF NOT EXISTS menu_state (
    id TEXT PRIMARY KEY,
    price INTEGER NOT NULL,
    available INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS orders (
    order_code TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    customer_email TEXT,
    fulfillment_type TEXT NOT NULL,
    delivery_zone_id TEXT,
    delivery_address TEXT,
    table_reservation_code TEXT,
    items_json TEXT NOT NULL,
    subtotal INTEGER NOT NULL,
    delivery_fee INTEGER NOT NULL,
    service_fee INTEGER NOT NULL,
    total INTEGER NOT NULL,
    payment_method TEXT NOT NULL,
    payment_status TEXT NOT NULL,
    payment_reference TEXT NOT NULL,
    kitchen_status TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS reservations (
    booking_code TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    guest_name TEXT NOT NULL,
    guest_phone TEXT NOT NULL,
    guest_email TEXT,
    date TEXT NOT NULL,
    time_slot TEXT NOT NULL,
    party_size INTEGER NOT NULL,
    zone TEXT NOT NULL,
    occasion TEXT,
    special_requests TEXT,
    deposit_required INTEGER NOT NULL DEFAULT 0,
    deposit_amount INTEGER NOT NULL DEFAULT 0,
    payment_status TEXT NOT NULL,
    payment_reference TEXT,
    status TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS staff_auth (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    passcode_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    claimed_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS staff_alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL,
    event_type TEXT NOT NULL,
    reference_code TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    acknowledged INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS alert_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    kitchen_whatsapp TEXT NOT NULL,
    kitchen_email TEXT NOT NULL,
    sound_enabled INTEGER NOT NULL DEFAULT 1,
    sms_enabled INTEGER NOT NULL DEFAULT 1,
    whatsapp_enabled INTEGER NOT NULL DEFAULT 1,
    email_enabled INTEGER NOT NULL DEFAULT 1,
    notify_customer_on_status INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS outbound_notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL,
    channel TEXT NOT NULL,
    recipient_role TEXT NOT NULL,
    recipient_contact TEXT NOT NULL,
    reference_code TEXT NOT NULL,
    event_type TEXT NOT NULL,
    message_preview TEXT NOT NULL,
    status TEXT NOT NULL,
    provider TEXT NOT NULL,
    error_detail TEXT
  );

  CREATE TABLE IF NOT EXISTS catering_inquiries (
    inquiry_code TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    organization_name TEXT NOT NULL,
    contact_name TEXT NOT NULL,
    contact_phone TEXT NOT NULL,
    contact_email TEXT,
    event_type TEXT NOT NULL,
    event_date TEXT NOT NULL,
    service_time TEXT NOT NULL,
    guest_count INTEGER NOT NULL,
    fulfillment_mode TEXT NOT NULL,
    venue_address TEXT,
    items_json TEXT NOT NULL,
    estimated_total INTEGER NOT NULL,
    notes TEXT,
    status TEXT NOT NULL
  );
`);

// Safely migrate existing alert_settings tables on disk
const alertCols = db.prepare('PRAGMA table_info(alert_settings)').all() as { name: string }[];
const existingColNames = new Set(alertCols.map((c) => c.name));
if (!existingColNames.has('sms_enabled')) {
  db.exec('ALTER TABLE alert_settings ADD COLUMN sms_enabled INTEGER NOT NULL DEFAULT 1;');
}
if (!existingColNames.has('whatsapp_enabled')) {
  db.exec('ALTER TABLE alert_settings ADD COLUMN whatsapp_enabled INTEGER NOT NULL DEFAULT 1;');
}
if (!existingColNames.has('email_enabled')) {
  db.exec('ALTER TABLE alert_settings ADD COLUMN email_enabled INTEGER NOT NULL DEFAULT 1;');
}
if (!existingColNames.has('notify_customer_on_status')) {
  db.exec('ALTER TABLE alert_settings ADD COLUMN notify_customer_on_status INTEGER NOT NULL DEFAULT 1;');
}

// Seed menu_state for any items missing
const nowIso = new Date().toISOString();
const insertMenuStmt = db.prepare(`
  INSERT OR IGNORE INTO menu_state (id, price, available, updated_at)
  VALUES (?, ?, 1, ?)
`);
for (const item of MENU_ITEMS) {
  insertMenuStmt.run(item.id, item.price, nowIso);
}

// Seed default alert settings if missing, and replace legacy placeholder line if still present
db.prepare(`
  INSERT OR IGNORE INTO alert_settings (
    id, kitchen_whatsapp, kitchen_email, sound_enabled,
    sms_enabled, whatsapp_enabled, email_enabled, notify_customer_on_status
  ) VALUES (1, ?, ?, 1, 1, 1, 1, 1)
`).run(RESTAURANT_INFO.phoneDisplay, RESTAURANT_INFO.email);

db.prepare(
  'UPDATE alert_settings SET kitchen_whatsapp = ? WHERE id = 1 AND kitchen_whatsapp IN (?, ?)'
).run(RESTAURANT_INFO.phoneDisplay, '+234 803 742 1908', '+234 902 244 9793');

// Seed one sample reservation only if reservations table is completely empty
const resCountRow = db.prepare('SELECT COUNT(*) AS count FROM reservations').get() as { count: number };
if (resCountRow.count === 0) {
  db.prepare(`
    INSERT INTO reservations (
      booking_code, created_at, guest_name, guest_phone, guest_email,
      date, time_slot, party_size, zone, occasion, special_requests,
      deposit_required, deposit_amount, payment_status, payment_reference, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'EMB-RES-2401',
    nowIso,
    'Dr. Adekunle Bello',
    '+234 803 555 0192',
    'adekunle.bello@example.ng',
    nowIso.split('T')[0],
    '01:00 PM',
    4,
    'vip-lounge',
    'Business Lunch',
    'Quiet corner table in the VIP Lounge',
    1,
    RESTAURANT_INFO.vipDepositAmount,
    'paid',
    'PAY-VIP-994120',
    'confirmed'
  );
}

// Seed one initial order only if orders table is completely empty so Kitchen Dashboard has realistic starter data
const ordCountRow = db.prepare('SELECT COUNT(*) AS count FROM orders').get() as { count: number };
if (ordCountRow.count === 0) {
  const starterItems = [
    {
      id: 'amala',
      name: 'Amala',
      quantity: 2,
      unitPrice: 5610,
      selectedOptions: [
        {
          groupId: 'soup-pairing',
          groupTitle: 'Add Native Soups (Optional)',
          choiceId: 'ewedu-soup',
          choiceLabel: 'Ewedu Soup',
          priceDelta: 330,
        },
        {
          groupId: 'soup-pairing',
          groupTitle: 'Add Native Soups (Optional)',
          choiceId: 'gbegiri-soup',
          choiceLabel: 'Gbegiri Soup',
          priceDelta: 330,
        },
        {
          groupId: 'protein-addons',
          groupTitle: 'Add Proteins (Optional)',
          choiceId: 'bokoto',
          choiceLabel: 'Bokoto (Cow Foot)',
          priceDelta: 4400,
        },
      ],
      specialNote: 'Hot gbegiri & ewedu',
    },
  ];
  const subtotal = 11220;
  const deliveryFee = RESTAURANT_INFO.standardDeliveryFee;
  const serviceFee = Math.round(subtotal * RESTAURANT_INFO.serviceFeeRate);
  db.prepare(`
    INSERT INTO orders (
      order_code, created_at, customer_name, customer_phone, customer_email,
      fulfillment_type, delivery_zone_id, delivery_address, table_reservation_code,
      items_json, subtotal, delivery_fee, service_fee, total,
      payment_method, payment_status, payment_reference, kitchen_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'EMB-ORD-104200',
    nowIso,
    'Mrs. Funke Adegoke',
    '+234 805 214 8830',
    'funke.adegoke@example.ng',
    'delivery',
    'jaleyemi-station',
    '12 Station Road, near Jaleyemi Junction, Osogbo',
    '',
    JSON.stringify(starterItems),
    subtotal,
    deliveryFee,
    serviceFee,
    subtotal + deliveryFee + serviceFee,
    'card',
    'paid',
    'PAY-518290',
    'preparing'
  );
}

type OrderRow = {
  order_code: string;
  created_at: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  fulfillment_type: string;
  delivery_zone_id: string | null;
  delivery_address: string | null;
  table_reservation_code: string | null;
  items_json: string;
  subtotal: number;
  delivery_fee: number;
  service_fee: number;
  total: number;
  payment_method: string;
  payment_status: string;
  payment_reference: string;
  kitchen_status: string;
};

type ReservationRow = {
  booking_code: string;
  created_at: string;
  guest_name: string;
  guest_phone: string;
  guest_email: string | null;
  date: string;
  time_slot: string;
  party_size: number;
  zone: string;
  occasion: string | null;
  special_requests: string | null;
  deposit_required: number;
  deposit_amount: number;
  payment_status: string;
  payment_reference: string | null;
  status: string;
};

function mapOrderRow(row: OrderRow): OrderRecord {
  return {
    orderCode: row.order_code,
    createdAt: row.created_at,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    customerEmail: row.customer_email || undefined,
    fulfillmentType: row.fulfillment_type as FulfillmentType,
    deliveryZoneId: row.delivery_zone_id || undefined,
    deliveryAddress: row.delivery_address || undefined,
    tableReservationCode: row.table_reservation_code || undefined,
    items: JSON.parse(row.items_json),
    subtotal: row.subtotal,
    deliveryFee: row.delivery_fee,
    serviceFee: row.service_fee,
    total: row.total,
    paymentMethod: row.payment_method as PaymentMethod,
    paymentStatus: row.payment_status as OrderRecord['paymentStatus'],
    paymentReference: row.payment_reference,
    kitchenStatus: row.kitchen_status as KitchenOrderStatus,
  };
}

function mapReservationRow(row: ReservationRow): ReservationRecord {
  return {
    bookingCode: row.booking_code,
    createdAt: row.created_at,
    guestName: row.guest_name,
    guestPhone: row.guest_phone,
    guestEmail: row.guest_email || '',
    date: row.date,
    timeSlot: row.time_slot,
    partySize: row.party_size,
    zone: row.zone as DiningZone,
    occasion: row.occasion || undefined,
    specialRequests: row.special_requests || undefined,
    depositRequired: row.deposit_required === 1,
    depositAmount: row.deposit_amount,
    paymentStatus: row.payment_status as ReservationRecord['paymentStatus'],
    paymentReference: row.payment_reference || undefined,
    status: row.status as ReservationStatus,
  };
}

// Menu State Helpers
export function getAllMenuStates(): Record<string, MenuStateOverride> {
  const rows = db.prepare('SELECT id, price, available, updated_at FROM menu_state').all() as {
    id: string;
    price: number;
    available: number;
    updated_at: string;
  }[];
  const map: Record<string, MenuStateOverride> = {};
  for (const r of rows) {
    map[r.id] = {
      id: r.id,
      price: r.price,
      available: r.available === 1,
      updatedAt: r.updated_at,
    };
  }
  return map;
}

export function updateMenuState(id: string, updates: { price?: number; available?: boolean }): MenuStateOverride | null {
  const existing = db.prepare('SELECT id, price, available FROM menu_state WHERE id = ?').get(id) as
    | { id: string; price: number; available: number }
    | undefined;
  if (!existing) return null;

  const nextPrice =
    typeof updates.price === 'number' && Number.isFinite(updates.price) && updates.price >= 100
      ? Math.round(updates.price)
      : existing.price;
  const nextAvailable =
    typeof updates.available === 'boolean' ? (updates.available ? 1 : 0) : existing.available;
  const updatedAt = new Date().toISOString();

  db.prepare('UPDATE menu_state SET price = ?, available = ?, updated_at = ? WHERE id = ?').run(
    nextPrice,
    nextAvailable,
    updatedAt,
    id
  );
  return {
    id,
    price: nextPrice,
    available: nextAvailable === 1,
    updatedAt,
  };
}

// Order Helpers
export function insertOrder(order: OrderRecord): void {
  db.prepare(`
    INSERT INTO orders (
      order_code, created_at, customer_name, customer_phone, customer_email,
      fulfillment_type, delivery_zone_id, delivery_address, table_reservation_code,
      items_json, subtotal, delivery_fee, service_fee, total,
      payment_method, payment_status, payment_reference, kitchen_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    order.orderCode,
    order.createdAt,
    order.customerName,
    order.customerPhone,
    order.customerEmail || '',
    order.fulfillmentType,
    order.deliveryZoneId || '',
    order.deliveryAddress || '',
    order.tableReservationCode || '',
    JSON.stringify(order.items),
    order.subtotal,
    order.deliveryFee,
    order.serviceFee,
    order.total,
    order.paymentMethod,
    order.paymentStatus,
    order.paymentReference,
    order.kitchenStatus
  );
}

export function getOrderByCode(code: string): OrderRecord | null {
  const row = db
    .prepare('SELECT * FROM orders WHERE order_code = ?')
    .get(code.toUpperCase()) as OrderRow | undefined;
  return row ? mapOrderRow(row) : null;
}

export function getOrderByPaymentReference(reference: string): OrderRecord | null {
  const row = db
    .prepare('SELECT * FROM orders WHERE payment_reference = ?')
    .get(reference.trim()) as OrderRow | undefined;
  return row ? mapOrderRow(row) : null;
}

export function listAllOrders(): OrderRecord[] {
  const rows = db.prepare('SELECT * FROM orders ORDER BY created_at DESC LIMIT 200').all() as OrderRow[];
  return rows.map(mapOrderRow);
}

export function updateOrderStatus(
  orderCode: string,
  updates: { kitchenStatus?: KitchenOrderStatus; paymentStatus?: OrderRecord['paymentStatus'] }
): OrderRecord | null {
  const existing = getOrderByCode(orderCode);
  if (!existing) return null;
  const nextKitchen = updates.kitchenStatus || existing.kitchenStatus;
  const nextPayment = updates.paymentStatus || existing.paymentStatus;
  db.prepare('UPDATE orders SET kitchen_status = ?, payment_status = ? WHERE order_code = ?').run(
    nextKitchen,
    nextPayment,
    existing.orderCode
  );
  return getOrderByCode(existing.orderCode);
}

// Reservation Helpers
export function insertReservation(resRecord: ReservationRecord): void {
  db.prepare(`
    INSERT INTO reservations (
      booking_code, created_at, guest_name, guest_phone, guest_email,
      date, time_slot, party_size, zone, occasion, special_requests,
      deposit_required, deposit_amount, payment_status, payment_reference, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    resRecord.bookingCode,
    resRecord.createdAt,
    resRecord.guestName,
    resRecord.guestPhone,
    resRecord.guestEmail,
    resRecord.date,
    resRecord.timeSlot,
    resRecord.partySize,
    resRecord.zone,
    resRecord.occasion || '',
    resRecord.specialRequests || '',
    resRecord.depositRequired ? 1 : 0,
    resRecord.depositAmount,
    resRecord.paymentStatus,
    resRecord.paymentReference || '',
    resRecord.status
  );
}

export function getReservationByCode(code: string): ReservationRecord | null {
  const row = db
    .prepare('SELECT * FROM reservations WHERE booking_code = ?')
    .get(code.toUpperCase()) as ReservationRow | undefined;
  return row ? mapReservationRow(row) : null;
}

export function getReservationByPaymentReference(reference: string): ReservationRecord | null {
  const row = db
    .prepare('SELECT * FROM reservations WHERE payment_reference = ?')
    .get(reference.trim()) as ReservationRow | undefined;
  return row ? mapReservationRow(row) : null;
}

export function listAllReservations(): ReservationRecord[] {
  const rows = db
    .prepare('SELECT * FROM reservations ORDER BY date DESC, created_at DESC LIMIT 200')
    .all() as ReservationRow[];
  return rows.map(mapReservationRow);
}

export function updateReservationRecord(
  bookingCode: string,
  updates: { status?: ReservationStatus; paymentStatus?: ReservationRecord['paymentStatus']; paymentReference?: string }
): ReservationRecord | null {
  const existing = getReservationByCode(bookingCode);
  if (!existing) return null;
  const nextStatus = updates.status || existing.status;
  const nextPayment = updates.paymentStatus || existing.paymentStatus;
  const nextRef = updates.paymentReference ?? existing.paymentReference ?? '';
  db.prepare(
    'UPDATE reservations SET status = ?, payment_status = ?, payment_reference = ? WHERE booking_code = ?'
  ).run(nextStatus, nextPayment, nextRef, existing.bookingCode);
  return getReservationByCode(existing.bookingCode);
}

// Staff Auth Helpers (First-Run Claim Flow)
export function getStaffAuthRecord(): { passcodeHash: string; salt: string; claimedAt: string } | null {
  const row = db
    .prepare('SELECT passcode_hash, salt, claimed_at FROM staff_auth WHERE id = 1')
    .get() as { passcode_hash: string; salt: string; claimed_at: string } | undefined;
  if (!row) return null;
  return {
    passcodeHash: row.passcode_hash,
    salt: row.salt,
    claimedAt: row.claimed_at,
  };
}

export function claimStaffPasscode(passcodeHash: string, salt: string): boolean {
  const res = db
    .prepare(
      'INSERT OR IGNORE INTO staff_auth (id, passcode_hash, salt, claimed_at) VALUES (1, ?, ?, ?)'
    )
    .run(passcodeHash, salt, new Date().toISOString());
  return res.changes > 0;
}

// Staff Alert & Settings Helpers
export function createStaffAlert(alert: {
  eventType: StaffAlert['eventType'];
  referenceCode: string;
  title: string;
  message: string;
  customerPhone: string;
}): void {
  db.prepare(`
    INSERT INTO staff_alerts (created_at, event_type, reference_code, title, message, customer_phone, acknowledged)
    VALUES (?, ?, ?, ?, ?, ?, 0)
  `).run(
    new Date().toISOString(),
    alert.eventType,
    alert.referenceCode,
    alert.title,
    alert.message,
    alert.customerPhone
  );
}

export function listStaffAlerts(): StaffAlert[] {
  const rows = db
    .prepare('SELECT * FROM staff_alerts ORDER BY id DESC LIMIT 40')
    .all() as {
    id: number;
    created_at: string;
    event_type: string;
    reference_code: string;
    title: string;
    message: string;
    customer_phone: string;
    acknowledged: number;
  }[];
  return rows.map((r) => ({
    id: r.id,
    createdAt: r.created_at,
    eventType: r.event_type as StaffAlert['eventType'],
    referenceCode: r.reference_code,
    title: r.title,
    message: r.message,
    customerPhone: r.customer_phone,
    acknowledged: r.acknowledged === 1,
  }));
}

export function acknowledgeAllAlerts(): void {
  db.prepare('UPDATE staff_alerts SET acknowledged = 1 WHERE acknowledged = 0').run();
}

export function getAlertSettings(): AlertSettings {
  const row = db
    .prepare(
      `SELECT kitchen_whatsapp, kitchen_email, sound_enabled,
              sms_enabled, whatsapp_enabled, email_enabled, notify_customer_on_status
       FROM alert_settings WHERE id = 1`
    )
    .get() as
    | {
        kitchen_whatsapp: string;
        kitchen_email: string;
        sound_enabled: number;
        sms_enabled: number;
        whatsapp_enabled: number;
        email_enabled: number;
        notify_customer_on_status: number;
      }
    | undefined;
  return {
    kitchenWhatsapp: row?.kitchen_whatsapp || RESTAURANT_INFO.phoneDisplay,
    kitchenEmail: row?.kitchen_email || RESTAURANT_INFO.email,
    soundEnabled: row ? row.sound_enabled === 1 : true,
    smsEnabled: row ? row.sms_enabled === 1 : true,
    whatsappEnabled: row ? row.whatsapp_enabled === 1 : true,
    emailEnabled: row ? row.email_enabled === 1 : true,
    notifyCustomerOnStatus: row ? row.notify_customer_on_status === 1 : true,
  };
}

export function updateAlertSettings(settings: AlertSettings): AlertSettings {
  db.prepare(
    `UPDATE alert_settings
     SET kitchen_whatsapp = ?, kitchen_email = ?, sound_enabled = ?,
         sms_enabled = ?, whatsapp_enabled = ?, email_enabled = ?, notify_customer_on_status = ?
     WHERE id = 1`
  ).run(
    settings.kitchenWhatsapp,
    settings.kitchenEmail,
    settings.soundEnabled ? 1 : 0,
    settings.smsEnabled ? 1 : 0,
    settings.whatsappEnabled ? 1 : 0,
    settings.emailEnabled ? 1 : 0,
    settings.notifyCustomerOnStatus ? 1 : 0
  );
  return getAlertSettings();
}

export function insertOutboundNotification(entry: Omit<OutboundNotification, 'id'>): void {
  db.prepare(`
    INSERT INTO outbound_notifications (
      created_at, channel, recipient_role, recipient_contact,
      reference_code, event_type, message_preview, status, provider, error_detail
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    entry.createdAt,
    entry.channel,
    entry.recipientRole,
    entry.recipientContact,
    entry.referenceCode,
    entry.eventType,
    entry.messagePreview,
    entry.status,
    entry.provider,
    entry.errorDetail || null
  );
}

export function listOutboundNotifications(): OutboundNotification[] {
  const rows = db
    .prepare('SELECT * FROM outbound_notifications ORDER BY id DESC LIMIT 50')
    .all() as {
    id: number;
    created_at: string;
    channel: string;
    recipient_role: string;
    recipient_contact: string;
    reference_code: string;
    event_type: string;
    message_preview: string;
    status: string;
    provider: string;
    error_detail: string | null;
  }[];

  return rows.map((r) => ({
    id: r.id,
    createdAt: r.created_at,
    channel: r.channel as OutboundNotification['channel'],
    recipientRole: r.recipient_role as OutboundNotification['recipientRole'],
    recipientContact: r.recipient_contact,
    referenceCode: r.reference_code,
    eventType: r.event_type,
    messagePreview: r.message_preview,
    status: r.status as OutboundNotification['status'],
    provider: r.provider,
    errorDetail: r.error_detail || undefined,
  }));
}

type CateringRow = {
  inquiry_code: string;
  created_at: string;
  organization_name: string;
  contact_name: string;
  contact_phone: string;
  contact_email: string | null;
  event_type: string;
  event_date: string;
  service_time: string;
  guest_count: number;
  fulfillment_mode: string;
  venue_address: string | null;
  items_json: string;
  estimated_total: number;
  notes: string | null;
  status: string;
};

function mapCateringRow(row: CateringRow): CateringInquiryRecord {
  return {
    inquiryCode: row.inquiry_code,
    createdAt: row.created_at,
    organizationName: row.organization_name,
    contactName: row.contact_name,
    contactPhone: row.contact_phone,
    contactEmail: row.contact_email || undefined,
    eventType: row.event_type,
    eventDate: row.event_date,
    serviceTime: row.service_time,
    guestCount: row.guest_count,
    fulfillmentMode: row.fulfillment_mode === 'pickup' ? 'pickup' : 'delivery',
    venueAddress: row.venue_address || undefined,
    items: JSON.parse(row.items_json),
    estimatedTotal: row.estimated_total,
    notes: row.notes || undefined,
    status: row.status as CateringInquiryStatus,
  };
}

export function insertCateringInquiry(record: CateringInquiryRecord): void {
  db.prepare(`
    INSERT INTO catering_inquiries (
      inquiry_code, created_at, organization_name, contact_name, contact_phone,
      contact_email, event_type, event_date, service_time, guest_count,
      fulfillment_mode, venue_address, items_json, estimated_total, notes, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    record.inquiryCode,
    record.createdAt,
    record.organizationName,
    record.contactName,
    record.contactPhone,
    record.contactEmail || '',
    record.eventType,
    record.eventDate,
    record.serviceTime,
    record.guestCount,
    record.fulfillmentMode,
    record.venueAddress || '',
    JSON.stringify(record.items),
    record.estimatedTotal,
    record.notes || '',
    record.status
  );
}

export function getCateringByCode(code: string): CateringInquiryRecord | null {
  const row = db
    .prepare('SELECT * FROM catering_inquiries WHERE inquiry_code = ?')
    .get(code.toUpperCase()) as CateringRow | undefined;
  return row ? mapCateringRow(row) : null;
}

export function listAllCateringInquiries(): CateringInquiryRecord[] {
  const rows = db
    .prepare('SELECT * FROM catering_inquiries ORDER BY created_at DESC LIMIT 100')
    .all() as CateringRow[];
  return rows.map(mapCateringRow);
}

export function updateCateringStatus(
  code: string,
  status: CateringInquiryStatus
): CateringInquiryRecord | null {
  const existing = getCateringByCode(code);
  if (!existing) return null;
  db.prepare('UPDATE catering_inquiries SET status = ? WHERE inquiry_code = ?').run(
    status,
    existing.inquiryCode
  );
  return getCateringByCode(existing.inquiryCode);
}

