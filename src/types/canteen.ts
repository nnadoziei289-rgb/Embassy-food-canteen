export type MenuCategory =
  | 'all'
  | 'swallows'
  | 'rice'
  | 'proteins'
  | 'drinks';

export interface DishOptionChoice {
  id: string;
  label: string;
  priceDelta: number;
  available?: boolean;
}

export interface DishOptionGroup {
  id: string;
  title: string;
  required: boolean;
  multiSelect: boolean;
  choices: DishOptionChoice[];
}

export type DietaryTag = 'vegetarian' | 'gluten-free' | 'spicy';

export interface MenuItem {
  id: string;
  name: string;
  category: Exclude<MenuCategory, 'all'>;
  categoryLabel: string;
  price: number;
  prepMinutes: number;
  description: string;
  image?: string;
  imagePosition?: string;
  motif: 'amala' | 'pounded-yam' | 'rice' | 'protein' | 'drink' | 'mart';
  signatureTag?: string;
  dietaryNote?: string;
  dietaryTags?: DietaryTag[];
  available?: boolean;
  optionGroups?: DishOptionGroup[];
}

export interface SelectedOption {
  groupId: string;
  groupTitle: string;
  choiceId: string;
  choiceLabel: string;
  priceDelta: number;
}

export interface CartItem {
  cartKey: string;
  menuItem: MenuItem;
  quantity: number;
  selectedOptions: SelectedOption[];
  specialNote?: string;
  unitPrice: number;
}

export type FulfillmentType = 'delivery' | 'pickup' | 'dine-in';

export interface DeliveryZone {
  id: string;
  name: string;
  landmarks: string;
  fee: number;
  etaMinutes: string;
}

export type PaymentMethod = 'card' | 'transfer' | 'ussd' | 'cod';

export type KitchenOrderStatus =
  | 'confirmed'
  | 'preparing'
  | 'ready'
  | 'dispatched'
  | 'completed';

export interface OrderRecord {
  orderCode: string;
  createdAt: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  fulfillmentType: FulfillmentType;
  deliveryZoneId?: string;
  deliveryAddress?: string;
  tableReservationCode?: string;
  items: {
    id: string;
    name: string;
    quantity: number;
    unitPrice: number;
    selectedOptions: SelectedOption[];
    specialNote?: string;
  }[];
  subtotal: number;
  deliveryFee: number;
  serviceFee: number;
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus: 'paid' | 'pending_transfer' | 'pay_on_arrival';
  paymentReference: string;
  kitchenStatus: KitchenOrderStatus;
}

export type DiningZone = 'main-hall' | 'vip-lounge' | 'family-booth';

export type ReservationStatus = 'confirmed' | 'seated' | 'completed' | 'cancelled';

export interface ReservationRecord {
  bookingCode: string;
  createdAt: string;
  guestName: string;
  guestPhone: string;
  guestEmail: string;
  date: string;
  timeSlot: string;
  partySize: number;
  zone: DiningZone;
  occasion?: string;
  specialRequests?: string;
  depositRequired: boolean;
  depositAmount: number;
  paymentStatus: 'paid' | 'none';
  paymentReference?: string;
  status: ReservationStatus;
}

export interface StaffAlert {
  id: number;
  createdAt: string;
  eventType:
    | 'new_order'
    | 'new_reservation'
    | 'payment_confirmed'
    | 'new_catering'
    | 'whatsapp_message';
  referenceCode: string;
  title: string;
  message: string;
  customerPhone: string;
  acknowledged: boolean;
}

export interface AlertSettings {
  kitchenWhatsapp: string;
  kitchenEmail: string;
  soundEnabled: boolean;
  smsEnabled: boolean;
  whatsappEnabled: boolean;
  emailEnabled: boolean;
  notifyCustomerOnStatus: boolean;
}

export interface NotificationChannelStatus {
  smsConfigured: boolean;
  whatsappConfigured: boolean;
  whatsappWebhookConfigured: boolean;
  emailConfigured: boolean;
  paystackConfigured: boolean;
}

export interface BankTransferDetails {
  bankName: string;
  accountName: string;
  accountNumber: string;
  configured: boolean;
}

export interface PaymentPublicConfig {
  paystackConfigured: boolean;
  whatsappConfigured: boolean;
  whatsappPhone: string;
  bankDetails: BankTransferDetails;
}

export interface OutboundNotification {
  id: number;
  createdAt: string;
  channel: 'sms' | 'whatsapp' | 'email';
  recipientRole: 'kitchen' | 'customer';
  recipientContact: string;
  referenceCode: string;
  eventType: string;
  messagePreview: string;
  status: 'sent' | 'skipped_unconfigured' | 'failed';
  provider: string;
  errorDetail?: string;
}

export interface MenuStateOverride {
  id: string;
  price: number;
  available: boolean;
  updatedAt: string;
}

export interface PatronReview {
  id: string;
  author: string;
  role: string;
  location: string;
  rating: number;
  highlight: string;
  quote: string;
}

export interface CateringPackage {
  id: string;
  name: string;
  servingLabel: string;
  unitLabel: string;
  pricePerUnit: number;
  minUnits: number;
  category: 'Office & Hospital Packs' | 'Party Coolers & Trays' | 'Proteins & Drinks';
  description: string;
}

export type CateringInquiryStatus =
  | 'pending'
  | 'quoted'
  | 'confirmed'
  | 'completed'
  | 'cancelled';

export interface CateringInquiryItem {
  packageId: string;
  name: string;
  unitLabel: string;
  quantity: number;
  unitPrice: number;
}

export interface CateringInquiryRecord {
  inquiryCode: string;
  createdAt: string;
  organizationName: string;
  contactName: string;
  contactPhone: string;
  contactEmail?: string;
  eventType: string;
  eventDate: string;
  serviceTime: string;
  guestCount: number;
  fulfillmentMode: 'delivery' | 'pickup';
  venueAddress?: string;
  items: CateringInquiryItem[];
  estimatedTotal: number;
  notes?: string;
  status: CateringInquiryStatus;
}

