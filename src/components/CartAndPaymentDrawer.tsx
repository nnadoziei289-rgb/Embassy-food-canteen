import {
  ArrowLeft,
  Banknote,
  Bell,
  BellRing,
  Building,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  MessageSquare,
  Minus,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { DELIVERY_ZONES, formatNaira, RESTAURANT_INFO } from '../data/embassyData';
import type {
  CartItem,
  FulfillmentType,
  KitchenOrderStatus,
  OrderRecord,
  PaymentMethod,
  PaymentPublicConfig,
} from '../types/canteen';
import type { NotificationPermissionState } from '../utils/orderNotifications';
import OrderProgressStepper from './OrderProgressStepper';

interface CartAndPaymentDrawerProps {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQty: (cartKey: string, delta: number) => void;
  onRemoveItem: (cartKey: string) => void;
  onClearCart: () => void;
  linkedReservationCode?: string;
  initialMode?: 'bag' | 'track';
  watchedOrders: Record<string, KitchenOrderStatus>;
  notificationPermission: NotificationPermissionState;
  onToggleOrderWatch: (order: OrderRecord) => Promise<void> | void;
  latestOrderUpdates: Record<string, OrderRecord>;
  externalTrackOrderCode?: string;
}

const USSD_BANKS = [
  { id: 'gtb', name: 'GTBank', prefix: '*737*2*' },
  { id: 'zenith', name: 'Zenith Bank', prefix: '*966*' },
  { id: 'access', name: 'Access Bank', prefix: '*901*' },
  { id: 'firstbank', name: 'First Bank', prefix: '*894*' },
];

const LAST_ORDER_STORAGE_KEY = 'embassy_last_order_code_v1';

function isValidNigerianPhone(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('0') && digits.length === 11) return true;
  if (digits.length === 10 && /^[789]/.test(digits)) return true;
  return digits.startsWith('234') && digits.length >= 13 && digits.length <= 15;
}

export default function CartAndPaymentDrawer({
  open,
  onClose,
  items,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  linkedReservationCode = '',
  initialMode = 'bag',
  watchedOrders,
  notificationPermission,
  onToggleOrderWatch,
  latestOrderUpdates,
  externalTrackOrderCode = '',
}: CartAndPaymentDrawerProps) {
  const [step, setStep] = useState<'bag' | 'checkout' | 'receipt' | 'status'>('bag');
  const [fulfillmentType, setFulfillmentType] = useState<FulfillmentType>('delivery');
  const [deliveryZoneId, setDeliveryZoneId] = useState(DELIVERY_ZONES[0].id);
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [tableCode, setTableCode] = useState(linkedReservationCode);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [selectedUssdBank, setSelectedUssdBank] = useState(USSD_BANKS[0].id);
  const [paymentConfig, setPaymentConfig] = useState<PaymentPublicConfig>({
    paystackConfigured: false,
    whatsappConfigured: false,
    whatsappPhone: RESTAURANT_INFO.phoneDisplay,
    bankDetails: {
      bankName: '',
      accountName: '',
      accountNumber: '',
      configured: false,
    },
  });

  const [submitting, setSubmitting] = useState(false);
  const [confirmingTransfer, setConfirmingTransfer] = useState(false);
  const [transferReported, setTransferReported] = useState(false);
  const [verifyingPaystack, setVerifyingPaystack] = useState(false);
  const [paystackAuthUrl, setPaystackAuthUrl] = useState<string | null>(null);
  const [paystackNotice, setPaystackNotice] = useState('');
  const [copiedAccount, setCopiedAccount] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [completedOrder, setCompletedOrder] = useState<OrderRecord | null>(null);

  const [statusOrderId, setStatusOrderId] = useState(() => {
    try {
      return localStorage.getItem(LAST_ORDER_STORAGE_KEY) || 'EMB-ORD-104200';
    } catch {
      return 'EMB-ORD-104200';
    }
  });
  const [statusOrder, setStatusOrder] = useState<OrderRecord | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusError, setStatusError] = useState('');

  useEffect(() => {
    if (!open) return;
    let active = true;
    fetch('/api/payments/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PaymentPublicConfig | null) => {
        if (active && data && data.bankDetails) {
          setPaymentConfig(data);
          setPaymentMethod((prev) => {
            if (prev === 'card' && !data.paystackConfigured) {
              return data.bankDetails.configured ? 'transfer' : 'cod';
            }
            if ((prev === 'transfer' || prev === 'ussd') && !data.paystackConfigured && !data.bankDetails.configured) {
              return 'cod';
            }
            return prev;
          });
        }
      })
      .catch(() => {
        // Keep safe defaults offline
      });
    return () => {
      active = false;
    };
  }, [open]);

  useEffect(() => {
    if (linkedReservationCode) {
      setTableCode(linkedReservationCode);
      setFulfillmentType('dine-in');
    }
  }, [linkedReservationCode]);

  useEffect(() => {
    if (!open) return;
    if (initialMode === 'track') {
      setStep('status');
    } else if (items.length > 0 && (step === 'receipt' || step === 'status') && !completedOrder) {
      setStep('bag');
    }
  }, [open, initialMode, items.length, step, completedOrder]);

  const fetchOrderStatus = useCallback(
    async (codeToLookup: string, target: 'status' | 'receipt' = 'status') => {
      const clean = codeToLookup.trim().toUpperCase();
      if (!clean) {
        setStatusError('Please enter an Order ID.');
        return;
      }
      setStatusError('');
      setStatusLoading(true);
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(clean)}`);
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Order ID not found.');
        }
        if (target === 'receipt') {
          setCompletedOrder(data.order);
        } else {
          setStatusOrder(data.order);
          setStatusOrderId(data.order.orderCode);
        }
      } catch (err) {
        if (target === 'status') {
          setStatusOrder(null);
        }
        setStatusError(err instanceof Error ? err.message : 'Unable to fetch order status.');
      } finally {
        setStatusLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!open || initialMode !== 'track') return;
    setStep('status');
    if (externalTrackOrderCode) {
      setStatusOrderId(externalTrackOrderCode);
      fetchOrderStatus(externalTrackOrderCode, 'status');
    } else if (!statusOrder) {
      fetchOrderStatus(statusOrderId || 'EMB-ORD-104200', 'status');
    }
    // Only auto-load when the drawer opens in track mode or an external code arrives
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialMode, externalTrackOrderCode]);

  useEffect(() => {
    if (statusOrder && latestOrderUpdates[statusOrder.orderCode]) {
      const latest = latestOrderUpdates[statusOrder.orderCode];
      if (
        latest.kitchenStatus !== statusOrder.kitchenStatus ||
        latest.paymentStatus !== statusOrder.paymentStatus
      ) {
        setStatusOrder(latest);
      }
    }
  }, [latestOrderUpdates, statusOrder]);

  useEffect(() => {
    if (completedOrder && latestOrderUpdates[completedOrder.orderCode]) {
      const latest = latestOrderUpdates[completedOrder.orderCode];
      if (
        latest.kitchenStatus !== completedOrder.kitchenStatus ||
        latest.paymentStatus !== completedOrder.paymentStatus
      ) {
        setCompletedOrder(latest);
      }
    }
  }, [latestOrderUpdates, completedOrder]);

  const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const activeZone = DELIVERY_ZONES.find((z) => z.id === deliveryZoneId) || DELIVERY_ZONES[0];
  const deliveryFee =
    fulfillmentType === 'delivery'
      ? subtotal >= RESTAURANT_INFO.freeDeliveryThreshold
        ? 0
        : activeZone.fee
      : 0;
  const serviceFee = Math.round(subtotal * RESTAURANT_INFO.serviceFeeRate);
  const grandTotal = subtotal + deliveryFee + serviceFee;

  const hasSoldOutInBag = items.some((line) => line.menuItem.available === false);

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setPaystackNotice('');
    setPaystackAuthUrl(null);
    setTransferReported(false);

    if (hasSoldOutInBag) {
      setErrorMsg('Please remove sold-out items from your bag before placing your order.');
      return;
    }
    if (!customerName.trim() || !customerPhone.trim()) {
      setErrorMsg('Please enter your name and phone number.');
      return;
    }
    if (!isValidNigerianPhone(customerPhone)) {
      setErrorMsg('Please enter a valid Nigerian phone number (e.g. 0803 123 4567).');
      return;
    }
    if (fulfillmentType === 'delivery' && !deliveryAddress.trim()) {
      setErrorMsg('Please enter your delivery street address in Osogbo.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName,
          customerPhone,
          customerEmail,
          fulfillmentType,
          deliveryZoneId,
          deliveryAddress,
          tableReservationCode: tableCode,
          paymentMethod,
          usePaystack: paymentMethod === 'card',
          items: items.map((item) => ({
            menuItemId: item.menuItem.id,
            quantity: item.quantity,
            selectedOptionIds: item.selectedOptions.map((o) => ({
              groupId: o.groupId,
              choiceId: o.choiceId,
            })),
            specialNote: item.specialNote,
          })),
        }),
      });
      const data = (await response.json()) as {
        order?: OrderRecord;
        error?: string;
        authorizationUrl?: string;
        paystackError?: string;
      };
      if (!response.ok || !data.order) {
        throw new Error(data.error || 'Unable to place order.');
      }
      if (
        typeof data.authorizationUrl === 'string' &&
        data.authorizationUrl.startsWith('https://')
      ) {
        setPaystackAuthUrl(data.authorizationUrl);
      } else if (data.paystackError) {
        setPaystackNotice(data.paystackError);
      }
      try {
        localStorage.setItem(LAST_ORDER_STORAGE_KEY, data.order.orderCode);
      } catch {
        // Ignore storage quota errors
      }
      setStatusOrderId(data.order.orderCode);
      setCompletedOrder(data.order);
      onClearCart();
      setStep('receipt');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Order submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmTransfer = async () => {
    if (!completedOrder) return;
    setConfirmingTransfer(true);
    setPaystackNotice('');
    try {
      const res = await fetch('/api/payments/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'order', code: completedOrder.orderCode }),
      });
      const data = await res.json();
      if (res.ok && data.order) {
        setCompletedOrder(data.order);
        if (data.pendingStaffVerification) {
          setTransferReported(true);
        }
      } else if (data.error) {
        setPaystackNotice(data.error);
      }
    } finally {
      setConfirmingTransfer(false);
    }
  };

  const handleVerifyPaystack = async (reference: string) => {
    if (!reference) return;
    setVerifyingPaystack(true);
    setPaystackNotice('');
    try {
      const res = await fetch('/api/payments/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reference }),
      });
      const data = (await res.json()) as {
        verified?: boolean;
        order?: OrderRecord;
        error?: string;
      };
      if (res.ok && data.verified && data.order) {
        setCompletedOrder(data.order);
        setPaystackAuthUrl(null);
      } else {
        setPaystackNotice(data.error || 'Payment not confirmed yet. Complete checkout on Paystack first.');
      }
    } catch {
      setPaystackNotice('Could not reach payment verification server.');
    } finally {
      setVerifyingPaystack(false);
    }
  };

  const handleCopyAccount = () => {
    navigator.clipboard?.writeText(paymentConfig.bankDetails.accountNumber);
    setCopiedAccount(true);
    window.setTimeout(() => setCopiedAccount(false), 1800);
  };

  const currentBank = USSD_BANKS.find((b) => b.id === selectedUssdBank) || USSD_BANKS[0];

  const getWhatsAppRecipientDigits = () => {
    const digits = (paymentConfig.whatsappPhone || RESTAURANT_INFO.phoneDisplay).replace(/\D/g, '');
    return digits.startsWith('0') ? `234${digits.slice(1)}` : digits;
  };

  const buildWhatsAppOrderReceiptUrl = (order: OrderRecord) => {
    const normalized = getWhatsAppRecipientDigits();
    const linesText = order.items
      .map((item) => `• ${item.quantity}× ${item.name} — ${formatNaira(item.unitPrice * item.quantity)}`)
      .join('\n');
    const message = [
      `Hello Embassy Food Canteen (Osogbo), here is my order receipt (${order.orderCode}):`,
      '',
      linesText,
      '',
      `Total: ${formatNaira(order.total)}`,
      `Payment: ${order.paymentStatus.replace('_', ' ').toUpperCase()} (${order.paymentReference})`,
      `Name: ${order.customerName}`,
      `Phone: ${order.customerPhone}`,
      order.deliveryAddress ? `Address: ${order.deliveryAddress}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
  };

  const buildWhatsAppOrderUrl = () => {
    const normalized = getWhatsAppRecipientDigits();

    const linesText = items
      .map((item) => {
        const opts =
          item.selectedOptions.length > 0
            ? ` [${item.selectedOptions.map((o) => o.choiceLabel).join(', ')}]`
            : '';
        const note = item.specialNote ? ` (Note: ${item.specialNote})` : '';
        return `• ${item.quantity}× ${item.menuItem.name}${opts}${note} — ${formatNaira(
          item.unitPrice * item.quantity
        )}`;
      })
      .join('\n');

    const totalShown = step === 'bag' ? subtotal : grandTotal;
    const fulfillmentLine =
      fulfillmentType === 'delivery'
        ? `Delivery (${activeZone.name}): ${deliveryAddress || 'Address to confirm'}`
        : fulfillmentType === 'pickup'
          ? 'Jaleyemi Counter Pickup'
          : `Dine-In Table${tableCode ? ` (Ref: ${tableCode})` : ''}`;

    const message = [
      'Hello Embassy Food Canteen (Osogbo), I would like to place an order:',
      '',
      linesText,
      '',
      `Subtotal: ${formatNaira(subtotal)}`,
      step === 'checkout' ? `Fulfillment: ${fulfillmentLine}` : '',
      step === 'checkout' ? `Delivery Fee: ${deliveryFee === 0 ? 'Free' : formatNaira(deliveryFee)}` : '',
      step === 'checkout' ? `Packaging & Service: ${formatNaira(serviceFee)}` : '',
      `Total: ${formatNaira(totalShown)}`,
      customerName ? `Name: ${customerName}` : '',
      customerPhone ? `Phone: ${customerPhone}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
  };

  const renderNotificationOptIn = (order: OrderRecord) => {
    const isWatched = Boolean(watchedOrders[order.orderCode]);
    const isCompleted = order.kitchenStatus === 'completed';

    let helperCopy =
      'Opt in for instant browser and in-app updates as Jaleyemi Kitchen prepares and dispatches your order.';
    if (isCompleted) {
      helperCopy = 'This order is completed. Toggle off or track a newer order above.';
    } else if (isWatched) {
      helperCopy =
        notificationPermission === 'granted'
          ? 'Service worker & in-app alerts active · checking live every 5s.'
          : notificationPermission === 'denied' || notificationPermission === 'unsupported'
            ? 'In-app live alerts active (browser popups restricted) · checking every 5s.'
            : 'Live status alerts active · checking Jaleyemi Kitchen every 5s.';
    }

    return (
      <div className="p-3.5 rounded-lg bg-[#FFFBF5] border border-[#141715]/12 flex items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
              isWatched ? 'bg-[#0E5A36] text-white' : 'bg-white border border-[#141715]/12 text-[#525954]'
            }`}
          >
            {isWatched ? (
              <BellRing className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Bell className="w-4 h-4" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#141715]">
              Order Status Notifications
            </p>
            <p className="text-[11px] text-[#525954] mt-0.5 leading-snug">
              {helperCopy}
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={isWatched}
          aria-label={`Toggle preparation status notifications for ${order.orderCode}`}
          onClick={() => onToggleOrderWatch(order)}
          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0E5A36] focus-visible:ring-offset-2 ${
            isWatched
              ? 'bg-[#0E5A36] border-[#0E5A36]'
              : 'bg-[#E3DFD7] border-[#141715]/15'
          }`}
        >
          <span
            aria-hidden="true"
            className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
              isWatched ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </div>
    );
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50"
      role="dialog"
      aria-modal="true"
      aria-label="Order bag and payment checkout"
    >
      {/* Backdrop Click */}
      <div className="flex-1" onClick={onClose} />

      <aside className="drawer-slide-in w-full max-w-lg bg-[#FAF5EC] h-full flex flex-col border-l border-[rgba(29,25,23,0.16)] min-w-0">
            {/* Header */}
            <div className="px-5 py-4 bg-white border-b border-[#141715]/10 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  {step === 'checkout' && (
                    <button
                      type="button"
                      onClick={() => setStep('bag')}
                      aria-label="Back to bag"
                      className="w-8 h-8 inline-flex items-center justify-center rounded-lg hover:bg-[#F9EFE2] text-[#141715] cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                  )}
                  <div>
                    <h2 className="font-display text-lg font-semibold text-[#141715]">
                      {step === 'bag'
                        ? 'Your Order Bag'
                        : step === 'checkout'
                          ? 'Delivery & Payment'
                          : step === 'status'
                            ? 'Order Status'
                            : 'Order Receipt'}
                    </h2>
                    <p className="text-xs text-[#525954]">
                      Embassy Food Canteen · Jaleyemi, Osogbo
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close order drawer"
                  className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-[#525954] hover:text-[#141715] hover:bg-[#F9EFE2] transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Drawer Mode Switcher: Order Bag | Order Status */}
              {step !== 'checkout' && (
                <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#F9EFE2]">
                  <button
                    type="button"
                    onClick={() => setStep(completedOrder && items.length === 0 ? 'receipt' : 'bag')}
                    className={`py-1.5 px-3 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      step === 'bag' || step === 'receipt'
                        ? 'bg-white text-[#141715] shadow-xs'
                        : 'text-[#525954] hover:text-[#141715]'
                    }`}
                  >
                    Order Bag {items.length > 0 ? `(${items.reduce((s, i) => s + i.quantity, 0)})` : ''}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStep('status');
                      if (!statusOrder && statusOrderId) {
                        fetchOrderStatus(statusOrderId, 'status');
                      }
                    }}
                    className={`py-1.5 px-3 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      step === 'status'
                        ? 'bg-white text-[#141715] shadow-xs'
                        : 'text-[#525954] hover:text-[#141715]'
                    }`}
                  >
                    Order Status
                  </button>
                </div>
              )}
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5">
              {step === 'status' ? (
                <div className="space-y-5">
                  <div className="bg-white border border-[#141715]/10 rounded-xl p-5 space-y-4">
                    <div>
                      <h3 className="font-display text-lg font-semibold text-[#141715]">
                        Track Preparation & Delivery
                      </h3>
                      <p className="text-xs text-[#525954] mt-1">
                        Enter your Order ID to fetch real-time status from Jaleyemi Kitchen (sample:{' '}
                        <span className="font-mono text-[#141715]">EMB-ORD-104200</span>).
                      </p>
                    </div>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        fetchOrderStatus(statusOrderId, 'status');
                      }}
                      className="flex gap-2"
                    >
                      <div className="relative flex-1">
                        <Search className="w-4 h-4 text-[#525954] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={statusOrderId}
                          onChange={(e) => setStatusOrderId(e.target.value)}
                          placeholder="EMB-ORD-XXXXXX"
                          aria-label="Order ID"
                          className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-[#FFFBF5] border border-[#141715]/15 font-mono text-sm uppercase focus:outline-none focus:border-[#0E5A36]"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={statusLoading}
                        className="px-4 py-2.5 rounded-lg bg-[#0E5A36] text-white text-xs font-medium hover:bg-[#0A4328] cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
                      >
                        {statusLoading ? 'Fetching...' : 'Check Status'}
                      </button>
                    </form>

                    {statusError && (
                      <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2.5">
                        {statusError}
                      </p>
                    )}
                  </div>

                  {statusOrder && (
                    <div className="bg-white border border-[#0E5A36]/25 rounded-xl p-5 space-y-5">
                      <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#141715]/10">
                        <div>
                          <p className="font-mono text-xs text-[#525954] tabular-nums">
                            {statusOrder.orderCode} <span aria-hidden="true">·</span>{' '}
                            {statusOrder.fulfillmentType.toUpperCase()}
                          </p>
                          <h4 className="font-display text-lg font-semibold text-[#141715] mt-0.5">
                            {statusOrder.customerName}
                          </h4>
                          {statusOrder.deliveryAddress && (
                            <p className="text-xs text-[#525954] mt-0.5">
                              {statusOrder.deliveryAddress}
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => fetchOrderStatus(statusOrder.orderCode, 'status')}
                          disabled={statusLoading}
                          aria-label="Refresh live order status"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#141715]/15 text-xs font-medium text-[#141715] hover:bg-[#F9EFE2] cursor-pointer shrink-0"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${statusLoading ? 'animate-spin' : ''}`} />
                          <span>Refresh</span>
                        </button>
                      </div>

                      <OrderProgressStepper
                        kitchenStatus={statusOrder.kitchenStatus}
                        fulfillmentType={statusOrder.fulfillmentType}
                        deliveryEta={
                          DELIVERY_ZONES.find((z) => z.id === statusOrder.deliveryZoneId)
                            ?.etaMinutes || '30–40 mins'
                        }
                      />

                      {renderNotificationOptIn(statusOrder)}

                      <div className="pt-4 border-t border-[#141715]/10 space-y-2 text-xs">
                        <div className="flex justify-between text-[#525954]">
                          <span>Payment Status</span>
                          <span className="font-semibold text-[#141715]">
                            {statusOrder.paymentStatus === 'paid'
                              ? 'Paid'
                              : statusOrder.paymentStatus === 'pending_transfer'
                                ? 'Awaiting Payment Verification'
                                : 'Pay on Delivery / Pickup'}
                          </span>
                        </div>
                        <div className="flex justify-between text-[#525954]">
                          <span>Order Total</span>
                          <span className="font-mono font-semibold text-[#141715] tabular-nums">
                            {formatNaira(statusOrder.total)}
                          </span>
                        </div>
                      </div>

                      <a
                        href={buildWhatsAppOrderReceiptUrl(statusOrder)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full py-2.5 px-4 min-h-[44px] rounded-lg border border-[#0E5A36]/35 bg-[#FFFBF5] text-xs font-semibold text-[#0E5A36] hover:bg-[#0E5A36]/8 inline-flex items-center justify-center gap-2 transition-colors"
                      >
                        <MessageSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Ask Kitchen on WhatsApp ({statusOrder.orderCode})</span>
                      </a>
                    </div>
                  )}
                </div>
              ) : step === 'receipt' && completedOrder ? (
                <div className="space-y-5">
                  <div className="p-5 rounded-xl bg-white border border-[#0E5A36]/25 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <CheckCircle2 className="w-5 h-5 text-[#0E5A36] mt-0.5 shrink-0" />
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wider text-[#0E5A36]">
                            {completedOrder.paymentStatus === 'paid'
                              ? 'Payment Confirmed'
                              : completedOrder.paymentStatus === 'pending_transfer'
                                ? 'Awaiting Bank Transfer Verification'
                                : 'Pay on Delivery / Pickup'}
                          </p>
                          <h3 className="font-display text-xl font-semibold text-[#141715]">
                            Order {completedOrder.orderCode}
                          </h3>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => fetchOrderStatus(completedOrder.orderCode, 'receipt')}
                          aria-label="Refresh order status"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#141715]/15 text-xs font-medium text-[#141715] hover:bg-[#F9EFE2] cursor-pointer"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${statusLoading ? 'animate-spin' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => window.print()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#141715]/15 text-xs font-medium text-[#141715] hover:bg-[#F9EFE2] cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          Print
                        </button>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[#141715]/10 space-y-4">
                      <OrderProgressStepper
                        kitchenStatus={completedOrder.kitchenStatus}
                        fulfillmentType={completedOrder.fulfillmentType}
                        deliveryEta={
                          DELIVERY_ZONES.find((z) => z.id === completedOrder.deliveryZoneId)
                            ?.etaMinutes || '30–40 mins'
                        }
                      />

                      {renderNotificationOptIn(completedOrder)}
                    </div>

                    {completedOrder.paymentStatus === 'pending_transfer' && (
                      <div className="p-4 rounded-lg bg-[#FFFBF5] border border-[#141715]/15 space-y-3">
                        {paystackAuthUrl ? (
                          <div className="space-y-2.5">
                            <p className="text-xs font-semibold text-[#141715]">
                              Complete your {formatNaira(completedOrder.total)} payment via Paystack Checkout:
                            </p>
                            <a
                              href={paystackAuthUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="w-full py-2.5 px-4 min-h-[44px] rounded-lg bg-[#0E5A36] text-white text-xs font-semibold hover:bg-[#0A4328] inline-flex items-center justify-center gap-2 transition-colors"
                            >
                              <span>Pay {formatNaira(completedOrder.total)} on Paystack</span>
                              <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            </a>
                            <button
                              type="button"
                              onClick={() => handleVerifyPaystack(completedOrder.paymentReference)}
                              disabled={verifyingPaystack}
                              className="w-full py-2.5 px-4 min-h-[44px] rounded-lg border border-[#141715]/15 bg-white text-[#141715] text-xs font-semibold hover:bg-[#F9EFE2] cursor-pointer disabled:opacity-60"
                            >
                              {verifyingPaystack
                                ? 'Verifying with Paystack...'
                                : 'I Have Completed Payment · Verify Now'}
                            </button>
                          </div>
                        ) : paymentConfig.bankDetails.configured ? (
                          <>
                            <p className="text-xs font-semibold text-[#141715]">
                              Transfer {formatNaira(completedOrder.total)} to confirm kitchen dispatch:
                            </p>
                            <div className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded border border-[#141715]/10">
                              <div className="text-xs min-w-0">
                                <span className="text-[#525954] block truncate">
                                  {paymentConfig.bankDetails.bankName} · {paymentConfig.bankDetails.accountName}
                                </span>
                                <span className="font-mono font-semibold text-sm text-[#141715] tabular-nums">
                                  {paymentConfig.bankDetails.accountNumber}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={handleCopyAccount}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#F9EFE2] text-xs font-medium text-[#141715] cursor-pointer shrink-0"
                              >
                                {copiedAccount ? <Check className="w-3.5 h-3.5 text-[#0E5A36]" /> : <Copy className="w-3.5 h-3.5" />}
                                {copiedAccount ? 'Copied' : 'Copy'}
                              </button>
                            </div>
                            {paymentConfig.paystackConfigured ? (
                              <button
                                type="button"
                                onClick={() => handleVerifyPaystack(completedOrder.paymentReference)}
                                disabled={verifyingPaystack}
                                className="w-full py-2.5 min-h-[44px] rounded-lg bg-[#0E5A36] text-white text-xs font-medium hover:bg-[#0A4328] cursor-pointer disabled:opacity-60"
                              >
                                {verifyingPaystack ? 'Checking Paystack...' : 'Verify Paystack Reference'}
                              </button>
                            ) : transferReported ? (
                              <p className="text-xs font-medium text-[#0E5A36] bg-[#EEF4F0] border border-[#0E5A36]/25 rounded-lg px-3 py-2.5">
                                Kitchen notified! Staff will confirm your transfer alert and begin preparation shortly.
                              </p>
                            ) : (
                              <button
                                type="button"
                                onClick={handleConfirmTransfer}
                                disabled={confirmingTransfer}
                                className="w-full py-2.5 min-h-[44px] rounded-lg bg-[#0E5A36] text-white text-xs font-medium hover:bg-[#0A4328] cursor-pointer disabled:opacity-60"
                              >
                                {confirmingTransfer ? 'Notifying Kitchen...' : 'I Have Sent the Bank Transfer'}
                              </button>
                            )}
                          </>
                        ) : (
                          <p className="text-xs text-[#525954]">
                            Awaiting payment verification. You can also send your order receipt on WhatsApp below to confirm with Jaleyemi Kitchen.
                          </p>
                        )}
                        {paystackNotice && (
                          <p className="text-[11px] text-[#A61C24] font-medium">{paystackNotice}</p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Itemized Breakdown */}
                  <div className="p-5 rounded-xl bg-white border border-[#141715]/10 space-y-3 text-sm">
                    <h4 className="font-semibold text-[#141715]">Order Summary</h4>
                    <div className="divide-y divide-[#141715]/8">
                      {completedOrder.items.map((line, idx) => (
                        <div key={`${line.id}-${idx}`} className="py-2.5 flex justify-between gap-3">
                          <div>
                            <p className="font-medium text-[#141715]">
                              <span className="font-mono tabular-nums">{line.quantity}×</span> {line.name}
                            </p>
                            {line.selectedOptions.length > 0 && (
                              <p className="text-xs text-[#525954] mt-0.5">
                                {line.selectedOptions.map((o) => o.choiceLabel).join(' · ')}
                              </p>
                            )}
                          </div>
                          <span className="font-mono text-xs font-medium text-[#141715] tabular-nums shrink-0">
                            {formatNaira(line.unitPrice * line.quantity)}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="pt-3 border-t border-[#141715]/10 space-y-1.5 text-xs">
                      <div className="flex justify-between text-[#525954]">
                        <span>Subtotal</span>
                        <span className="font-mono tabular-nums">{formatNaira(completedOrder.subtotal)}</span>
                      </div>
                      <div className="flex justify-between text-[#525954]">
                        <span>Delivery Fee</span>
                        <span className="font-mono tabular-nums">{formatNaira(completedOrder.deliveryFee)}</span>
                      </div>
                      <div className="flex justify-between text-[#525954]">
                        <span>Service & Packaging</span>
                        <span className="font-mono tabular-nums">{formatNaira(completedOrder.serviceFee)}</span>
                      </div>
                      <div className="flex justify-between text-sm font-semibold text-[#141715] pt-2 border-t border-[#141715]/8">
                        <span>Total</span>
                        <span className="font-mono tabular-nums">{formatNaira(completedOrder.total)}</span>
                      </div>
                    </div>

                    <div className="pt-2 text-xs text-[#525954]">
                      Reference: <span className="font-mono text-[#141715]">{completedOrder.paymentReference}</span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <a
                      href={buildWhatsAppOrderReceiptUrl(completedOrder)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-4 min-h-[44px] rounded-lg border border-[#0E5A36]/35 bg-[#FFFBF5] text-xs font-semibold text-[#0E5A36] hover:bg-[#0E5A36]/8 inline-flex items-center justify-center gap-2 transition-colors"
                    >
                      <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Send Order Receipt on WhatsApp</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setCompletedOrder(null);
                        setPaystackAuthUrl(null);
                        setPaystackNotice('');
                        setStep('bag');
                        onClose();
                      }}
                      className="w-full py-3 min-h-[44px] rounded-lg bg-[#141715] text-white text-sm font-medium hover:bg-[#282D2A] cursor-pointer"
                    >
                      Done
                    </button>
                  </div>
                </div>
              ) : items.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center px-6 py-16">
                  <div className="w-14 h-14 rounded-full bg-[#F9EFE2] flex items-center justify-center mb-4">
                    <ShoppingBag className="w-6 h-6 text-[#525954]" />
                  </div>
                  <h3 className="font-display text-xl font-semibold text-[#141715]">
                    Your bag is empty
                  </h3>
                  <p className="text-sm text-[#525954] mt-1.5 max-w-xs">
                    Add signature Amala & Abula, Pounded Yam, Ofada Rice, or chilled Zobo from our
                    digital menu to begin checkout.
                  </p>
                </div>
              ) : step === 'bag' ? (
                <div className="space-y-4">
                  {items.map((item) => {
                    const isSoldOut = item.menuItem.available === false;
                    return (
                    <div
                      key={item.cartKey}
                      className={`p-4 rounded-xl bg-white border space-y-3 ${
                        isSoldOut ? 'border-[#A61C24]/45 bg-[#FFF7F7]' : 'border-[#141715]/10'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="font-display text-base font-semibold text-[#141715]">
                            {item.menuItem.name}{' '}
                            {isSoldOut && (
                              <span className="ml-1.5 text-xs font-sans font-semibold text-[#A61C24]">
                                · Sold Out
                              </span>
                            )}
                          </h3>
                          {item.selectedOptions.length > 0 && (
                            <p className="text-xs text-[#525954] mt-1 leading-relaxed">
                              {item.selectedOptions.map((o) => o.choiceLabel).join(' · ')}
                            </p>
                          )}
                          {item.specialNote && (
                            <p className="text-xs text-[#0E5A36] mt-1">Note: {item.specialNote}</p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.cartKey)}
                          aria-label={`Remove ${item.menuItem.name}`}
                          className="p-1.5 rounded text-[#525954] hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-[#141715]/8">
                        <div className="inline-flex items-center border border-[#141715]/15 rounded-lg bg-[#FFFBF5]">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.cartKey, -1)}
                            aria-label="Decrease quantity"
                            className="w-8 h-8 inline-flex items-center justify-center text-[#141715] hover:bg-[#F9EFE2] rounded-l-lg cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-8 text-center font-mono text-xs font-semibold tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.cartKey, 1)}
                            aria-label="Increase quantity"
                            className="w-8 h-8 inline-flex items-center justify-center text-[#141715] hover:bg-[#F9EFE2] rounded-r-lg cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <span className="font-mono text-sm font-semibold text-[#141715] tabular-nums">
                          {formatNaira(item.unitPrice * item.quantity)}
                        </span>
                      </div>
                    </div>
                    );
                  })}
                  {hasSoldOutInBag && (
                    <p role="alert" className="text-xs font-medium text-[#A61C24] bg-[#F9ECED] border border-[#A61C24]/25 rounded-lg px-3.5 py-2.5">
                      One or more dishes in your bag were marked Sold Out by the kitchen. Remove sold-out items to proceed to checkout.
                    </p>
                  )}
                </div>
              ) : (
                <form id="checkout-form" onSubmit={handleCheckoutSubmit} className="space-y-6">
                  {/* Fulfillment Type */}
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-[#525954] mb-2">
                      How would you like your meal?
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { id: 'delivery', label: 'Osogbo Delivery' },
                        { id: 'pickup', label: 'Jaleyemi Pickup' },
                        { id: 'dine-in', label: 'Dine-In Table' },
                      ].map((mode) => (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => setFulfillmentType(mode.id as FulfillmentType)}
                          className={`py-2.5 px-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                            fulfillmentType === mode.id
                              ? 'bg-[#0E5A36] border-[#0E5A36] text-white'
                              : 'bg-white border-[#141715]/15 text-[#141715] hover:bg-[#F9EFE2]'
                          }`}
                        >
                          {mode.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Delivery Zone & Address */}
                  {fulfillmentType === 'delivery' && (
                    <div className="space-y-3 p-4 rounded-xl bg-white border border-[#141715]/10">
                      <div>
                        <label htmlFor="del-zone" className="block text-xs font-semibold text-[#141715] mb-1.5">
                          Osogbo Delivery Zone
                        </label>
                        <select
                          id="del-zone"
                          value={deliveryZoneId}
                          onChange={(e) => setDeliveryZoneId(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-lg bg-[#FFFBF5] border border-[#141715]/15 text-xs sm:text-sm focus:outline-none focus:border-[#0E5A36]"
                        >
                          {DELIVERY_ZONES.map((z) => (
                            <option key={z.id} value={z.id}>
                              {z.name} — {subtotal >= RESTAURANT_INFO.freeDeliveryThreshold ? 'FREE' : formatNaira(z.fee)} ({z.etaMinutes})
                            </option>
                          ))}
                        </select>
                        <p className="text-[11px] text-[#525954] mt-1">
                          Free Osogbo delivery on orders from {formatNaira(RESTAURANT_INFO.freeDeliveryThreshold)}
                        </p>
                      </div>

                      <div>
                        <label htmlFor="del-addr" className="block text-xs font-semibold text-[#141715] mb-1.5">
                          Street Address & Closest Landmark
                        </label>
                        <input
                          id="del-addr"
                          type="text"
                          required
                          value={deliveryAddress}
                          onChange={(e) => setDeliveryAddress(e.target.value)}
                          placeholder="e.g. Plot 14, Opposite Jaleyemi Hospital / Station Rd"
                          className="w-full px-3 py-2.5 rounded-lg bg-[#FFFBF5] border border-[#141715]/15 text-sm focus:outline-none focus:border-[#0E5A36]"
                        />
                      </div>
                    </div>
                  )}

                  {fulfillmentType === 'dine-in' && (
                    <div className="p-4 rounded-xl bg-white border border-[#141715]/10">
                      <label htmlFor="table-res-code" className="block text-xs font-semibold text-[#141715] mb-1.5">
                        Table Reservation Code (Optional)
                      </label>
                      <input
                        id="table-res-code"
                        type="text"
                        value={tableCode}
                        onChange={(e) => setTableCode(e.target.value)}
                        placeholder="e.g. EMB-RES-2401 (or leave blank for walk-in)"
                        className="w-full px-3 py-2.5 rounded-lg bg-[#FFFBF5] border border-[#141715]/15 font-mono text-sm focus:outline-none focus:border-[#0E5A36]"
                      />
                    </div>
                  )}

                  {/* Customer Info */}
                  <div className="p-4 rounded-xl bg-white border border-[#141715]/10 space-y-3">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#525954]">
                      Contact Information
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Full Name"
                        aria-label="Full Name"
                        className="w-full px-3 py-2.5 rounded-lg bg-[#FFFBF5] border border-[#141715]/15 text-sm focus:outline-none focus:border-[#0E5A36]"
                      />
                      <input
                        type="tel"
                        required
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="+234 803..."
                        aria-label="Phone Number"
                        className="w-full px-3 py-2.5 rounded-lg bg-[#FFFBF5] border border-[#141715]/15 text-sm tabular-nums focus:outline-none focus:border-[#0E5A36]"
                      />
                    </div>
                    <input
                      type="email"
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="Email for receipt (optional)"
                      aria-label="Email Address"
                      className="w-full px-3 py-2.5 rounded-lg bg-[#FFFBF5] border border-[#141715]/15 text-sm focus:outline-none focus:border-[#0E5A36]"
                    />
                  </div>

                  {/* Payment Method Selection */}
                  <div className="p-4 rounded-xl bg-white border border-[#141715]/10 space-y-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#525954]">
                      Select Payment Method
                    </h3>

                    <div className="grid grid-cols-2 gap-2">
                      {[
                        {
                          id: 'cod',
                          label: 'Pay on Delivery',
                          Icon: Banknote,
                          enabled: true,
                        },
                        {
                          id: 'card',
                          label: 'Paystack Online',
                          Icon: CreditCard,
                          enabled: paymentConfig.paystackConfigured,
                        },
                        {
                          id: 'transfer',
                          label: 'Bank Transfer',
                          Icon: Building,
                          enabled: paymentConfig.bankDetails.configured || paymentConfig.paystackConfigured,
                        },
                        {
                          id: 'ussd',
                          label: 'Bank USSD',
                          Icon: Smartphone,
                          enabled: paymentConfig.bankDetails.configured || paymentConfig.paystackConfigured,
                        },
                      ].map(({ id, label, Icon, enabled }) => {
                        const active = paymentMethod === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            disabled={!enabled}
                            onClick={() => setPaymentMethod(id as PaymentMethod)}
                            className={`flex items-center gap-2 p-2.5 min-h-[44px] rounded-lg border text-xs font-medium transition-colors ${
                              !enabled
                                ? 'bg-[#F3EAD9]/60 border-[#141715]/10 text-[#525954]/60 cursor-not-allowed'
                                : active
                                  ? 'bg-[#0E5A36]/8 border-[#0E5A36] text-[#141715] cursor-pointer'
                                  : 'bg-[#FFFBF5] border-[#141715]/12 text-[#525954] hover:text-[#141715] cursor-pointer'
                            }`}
                          >
                            <Icon className="w-4 h-4 text-[#0E5A36] shrink-0" aria-hidden="true" />
                            <span className="truncate">{label}</span>
                          </button>
                        );
                      })}
                    </div>

                    {!paymentConfig.paystackConfigured && !paymentConfig.bankDetails.configured && (
                      <p className="text-[11px] text-[#525954] leading-snug">
                        Pay on Delivery (Cash or Rider POS) and WhatsApp ordering are active now. Online Card, Bank Transfer &amp; USSD activate automatically once payment credentials are added.
                      </p>
                    )}

                    {paymentMethod === 'card' && (
                      <div className="p-3.5 rounded-lg bg-[#FFFBF5] border border-[#141715]/10 space-y-1.5 text-xs text-[#525954]">
                        <div className="flex items-center gap-1.5 font-semibold text-[#141715]">
                          <ShieldCheck className="w-4 h-4 text-[#0E5A36] shrink-0" aria-hidden="true" />
                          <span>Paystack Hosted Checkout (Card, Bank &amp; USSD)</span>
                        </div>
                        <p className="leading-relaxed">
                          Click below to place your order and open Paystack’s encrypted payment page for Verve, Mastercard, Visa, Transfer, or USSD.
                        </p>
                      </div>
                    )}

                    {paymentMethod === 'transfer' && (
                      <div className="p-3 rounded-lg bg-[#FFFBF5] text-xs text-[#525954] space-y-1">
                        <p className="font-medium text-[#141715]">
                          Instant Naira Bank Transfer
                        </p>
                        {paymentConfig.bankDetails.configured ? (
                          <p>
                            Transfer to{' '}
                            <strong className="text-[#141715]">{paymentConfig.bankDetails.bankName}</strong>{' '}
                            (<span className="font-mono text-[#141715]">{paymentConfig.bankDetails.accountNumber}</span> ·{' '}
                            {paymentConfig.bankDetails.accountName}) after placing your order.
                          </p>
                        ) : (
                          <p>
                            Paystack generates a dedicated instant transfer account on the next step.
                          </p>
                        )}
                      </div>
                    )}

                    {paymentMethod === 'ussd' && (
                      <div className="space-y-2">
                        {paymentConfig.bankDetails.configured ? (
                          <>
                            <select
                              value={selectedUssdBank}
                              onChange={(e) => setSelectedUssdBank(e.target.value)}
                              aria-label="Select USSD Bank"
                              className="w-full px-3 py-2 rounded-lg bg-[#FFFBF5] border border-[#141715]/15 text-xs"
                            >
                              {USSD_BANKS.map((bank) => (
                                <option key={bank.id} value={bank.id}>
                                  {bank.name}
                                </option>
                              ))}
                            </select>
                            <p className="text-xs text-[#525954] bg-[#FFFBF5] p-2.5 rounded-lg">
                              Dial{' '}
                              <span className="font-mono font-semibold text-[#141715] tabular-nums">
                                {currentBank.prefix}
                                {grandTotal}*{paymentConfig.bankDetails.accountNumber}#
                              </span>{' '}
                              on your registered mobile line ({paymentConfig.bankDetails.bankName}).
                            </p>
                          </>
                        ) : (
                          <p className="text-xs text-[#525954] bg-[#FFFBF5] p-2.5 rounded-lg">
                            Paystack generates a live one-time USSD code for your Nigerian bank on checkout.
                          </p>
                        )}
                      </div>
                    )}

                    {paymentMethod === 'cod' && (
                      <p className="text-xs text-[#525954] bg-[#FFFBF5] p-3 rounded-lg">
                        Pay with Cash or Mobile POS terminal when your rider arrives in Osogbo or
                        at the Jaleyemi pickup counter. Total due:{' '}
                        <strong className="font-mono text-[#141715] tabular-nums">
                          {formatNaira(grandTotal)}
                        </strong>
                        .
                      </p>
                    )}
                  </div>

                  {errorMsg && (
                    <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
                      {errorMsg}
                    </p>
                  )}
                </form>
              )}
            </div>

            {/* Sticky Footer Totals */}
            {items.length > 0 && step !== 'receipt' && step !== 'status' && (
              <div className="p-5 bg-white border-t border-[#141715]/10 space-y-3">
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between text-[#525954]">
                    <span>Subtotal</span>
                    <span className="font-mono tabular-nums">{formatNaira(subtotal)}</span>
                  </div>
                  {step === 'checkout' && (
                    <>
                      <div className="flex justify-between text-[#525954]">
                        <span>
                          {fulfillmentType === 'delivery'
                            ? `Delivery (${activeZone.etaMinutes})`
                            : fulfillmentType === 'pickup'
                              ? 'Jaleyemi Counter Pickup'
                              : 'Dine-In Service'}
                        </span>
                        <span className="font-mono tabular-nums">
                          {deliveryFee === 0 ? 'Free' : formatNaira(deliveryFee)}
                        </span>
                      </div>
                      <div className="flex justify-between text-[#525954]">
                        <span>Packaging & Service ({Math.round(RESTAURANT_INFO.serviceFeeRate * 100)}%)</span>
                        <span className="font-mono tabular-nums">{formatNaira(serviceFee)}</span>
                      </div>
                    </>
                  )}
                  <div className="flex justify-between text-base font-semibold text-[#141715] pt-2 border-t border-[#141715]/10">
                    <span>{step === 'bag' ? 'Subtotal' : 'Total to Pay'}</span>
                    <span className="font-mono tabular-nums">
                      {formatNaira(step === 'bag' ? subtotal : grandTotal)}
                    </span>
                  </div>
                </div>

                {step === 'bag' ? (
                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled={hasSoldOutInBag}
                      onClick={() => setStep('checkout')}
                      className="w-full py-3 px-6 min-h-[46px] rounded-lg bg-[#B81D2B] text-white text-sm font-medium hover:bg-[#961522] active:scale-[0.99] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Proceed to Checkout &amp; Payment
                    </button>
                    <a
                      href={buildWhatsAppOrderUrl()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-4 min-h-[44px] rounded-lg border border-[#0E5A36]/35 bg-[#FFFBF5] text-xs font-semibold text-[#0E5A36] hover:bg-[#0E5A36]/8 inline-flex items-center justify-center gap-2 transition-colors"
                    >
                      <MessageSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        Order Directly via WhatsApp ({paymentConfig.whatsappPhone || RESTAURANT_INFO.phoneDisplay})
                      </span>
                    </a>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <button
                      type="submit"
                      form="checkout-form"
                      disabled={submitting}
                      className="w-full py-3 px-6 min-h-[46px] rounded-lg bg-[#B81D2B] text-white text-sm font-medium hover:bg-[#961522] active:scale-[0.99] transition-all tabular-nums cursor-pointer disabled:opacity-60"
                    >
                      {submitting
                        ? 'Processing Order...'
                        : paymentMethod === 'cod'
                          ? `Place Order · ${formatNaira(grandTotal)}`
                          : paymentMethod === 'card' && paymentConfig.paystackConfigured
                            ? `Proceed to Paystack · ${formatNaira(grandTotal)}`
                            : `Pay ${formatNaira(grandTotal)} & Confirm Order`}
                    </button>
                    <a
                      href={buildWhatsAppOrderUrl()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-4 min-h-[44px] rounded-lg border border-[#0E5A36]/35 bg-[#FFFBF5] text-xs font-semibold text-[#0E5A36] hover:bg-[#0E5A36]/8 inline-flex items-center justify-center gap-2 transition-colors"
                    >
                      <MessageSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        Or Send Order on WhatsApp ({paymentConfig.whatsappPhone || RESTAURANT_INFO.phoneDisplay})
                      </span>
                    </a>
                  </div>
                )}
              </div>
            )}
      </aside>
    </div>
  );
}
