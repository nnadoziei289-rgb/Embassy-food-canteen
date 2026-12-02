import {
  Bell,
  CalendarCheck,
  Check,
  CheckCircle2,
  ChefHat,
  Copy,
  CreditCard,
  Lock,
  LogOut,
  Mail,
  MessageSquare,
  RefreshCw,
  Send,
  Settings,
  Smartphone,
  Utensils,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { formatNaira } from '../data/embassyData';
import type {
  AlertSettings,
  CateringInquiryRecord,
  CateringInquiryStatus,
  KitchenOrderStatus,
  NotificationChannelStatus,
  OrderRecord,
  OutboundNotification,
  ReservationRecord,
  ReservationStatus,
  StaffAlert,
} from '../types/canteen';

interface StaffMenuRow {
  id: string;
  name: string;
  categoryLabel: string;
  price: number;
  available: boolean;
  updatedAt: string | null;
}

interface StaffDashboardModalProps {
  open: boolean;
  onClose: () => void;
  onMenuUpdated: () => void;
}

function playNotificationChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.11);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // Ignore audio context restrictions
  }
}

function buildSafeWhatsAppUrl(phone: string, text: string): string | null {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 7) return null;
  const normalized = digits.startsWith('0') ? `234${digits.slice(1)}` : digits;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

const KITCHEN_FLOW: { status: KitchenOrderStatus; label: string }[] = [
  { status: 'confirmed', label: 'Confirmed' },
  { status: 'preparing', label: 'Preparing' },
  { status: 'ready', label: 'Ready' },
  { status: 'dispatched', label: 'Dispatched' },
  { status: 'completed', label: 'Completed' },
];

export default function StaffDashboardModal({
  open,
  onClose,
  onMenuUpdated,
}: StaffDashboardModalProps) {
  // Keep auth bearer token strictly in React memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [needsSetup, setNeedsSetup] = useState<boolean>(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [confirmPasscodeInput, setConfirmPasscodeInput] = useState('');
  const [authError, setAuthError] = useState('');

  const [activeTab, setActiveTab] = useState<'orders' | 'reservations' | 'catering' | 'menu' | 'alerts'>('orders');
  const [orderFilter, setOrderFilter] = useState<'active' | 'all'>('active');
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [reservations, setReservations] = useState<ReservationRecord[]>([]);
  const [cateringInquiries, setCateringInquiries] = useState<CateringInquiryRecord[]>([]);
  const [menuRows, setMenuRows] = useState<StaffMenuRow[]>([]);
  const [alerts, setAlerts] = useState<StaffAlert[]>([]);
  const [outboundNotifications, setOutboundNotifications] = useState<OutboundNotification[]>([]);
  const [channelStatus, setChannelStatus] = useState<NotificationChannelStatus>({
    smsConfigured: false,
    whatsappConfigured: false,
    whatsappWebhookConfigured: false,
    emailConfigured: false,
    paystackConfigured: false,
  });
  const [copiedWebhook, setCopiedWebhook] = useState<'paystack' | 'whatsapp' | null>(null);
  const [alertSettings, setAlertSettings] = useState<AlertSettings>({
    kitchenWhatsapp: '',
    kitchenEmail: '',
    soundEnabled: true,
    smsEnabled: true,
    whatsappEnabled: true,
    emailEnabled: true,
    notifyCustomerOnStatus: true,
  });

  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [testFeedback, setTestFeedback] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const prevUnackRef = useRef<number>(0);

  const checkAuthStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/staff/auth-status');
      const data = await res.json();
      setNeedsSetup(Boolean(data.needsSetup));
    } catch {
      // ignore
    }
  }, []);

  const fetchDashboard = useCallback(
    async (silent = false) => {
      if (!token) return;
      if (!silent) setRefreshing(true);
      try {
        const res = await fetch('/api/staff/dashboard', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) {
          setToken(null);
          setAuthError('Your staff session expired. Please sign in again.');
          return;
        }
        const data = await res.json();
        if (res.ok) {
          setOrders(data.orders || []);
          setReservations(data.reservations || []);
          setCateringInquiries(data.cateringInquiries || []);
          setMenuRows(data.menu || []);
          setAlerts(data.alerts || []);
          setOutboundNotifications(data.outboundNotifications || []);
          if (data.channelStatus) {
            setChannelStatus(data.channelStatus);
          }
          if (data.alertSettings) {
            setAlertSettings(data.alertSettings);
          }

          const unreadCount = (data.alerts || []).filter((a: StaffAlert) => !a.acknowledged).length;
          if (
            unreadCount > prevUnackRef.current &&
            data.alertSettings?.soundEnabled
          ) {
            playNotificationChime();
          }
          prevUnackRef.current = unreadCount;
        }
      } finally {
        if (!silent) setRefreshing(false);
      }
    },
    [token]
  );

  useEffect(() => {
    if (!open) return;
    if (!token) {
      checkAuthStatus();
    } else {
      fetchDashboard(false);
    }
  }, [open, token, checkAuthStatus, fetchDashboard]);

  // Real-time kitchen polling while Staff Portal is open and authenticated
  useEffect(() => {
    if (!open || !token) return;
    const interval = window.setInterval(() => {
      fetchDashboard(true);
    }, 8000);
    return () => window.clearInterval(interval);
  }, [open, token, fetchDashboard]);

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (passcodeInput.trim().length < 4) {
      setAuthError('Passcode must be at least 4 characters.');
      return;
    }
    if (passcodeInput !== confirmPasscodeInput) {
      setAuthError('Passcodes do not match.');
      return;
    }
    setAuthLoading(true);
    try {
      const res = await fetch('/api/staff/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcodeInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Setup failed.');
      }
      setToken(data.token);
      setNeedsSetup(false);
      setPasscodeInput('');
      setConfirmPasscodeInput('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to save passcode.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const res = await fetch('/api/staff/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcodeInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Sign-in failed.');
      }
      setToken(data.token);
      setPasscodeInput('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleUpdateOrder = async (
    orderCode: string,
    updates: { kitchenStatus?: KitchenOrderStatus; paymentStatus?: OrderRecord['paymentStatus'] }
  ) => {
    if (!token) return;
    const res = await fetch(`/api/staff/orders/${encodeURIComponent(orderCode)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(updates),
    });
    if (res.ok) {
      const data = await res.json();
      setOrders((prev) => prev.map((o) => (o.orderCode === orderCode ? data.order : o)));
    }
  };

  const handleUpdateReservation = async (
    bookingCode: string,
    updates: { status?: ReservationStatus; paymentStatus?: ReservationRecord['paymentStatus'] }
  ) => {
    if (!token) return;
    const res = await fetch(`/api/staff/reservations/${encodeURIComponent(bookingCode)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(updates),
    });
    if (res.ok) {
      const data = await res.json();
      setReservations((prev) =>
        prev.map((r) => (r.bookingCode === bookingCode ? data.reservation : r))
      );
    }
  };

  const handleUpdateCatering = async (inquiryCode: string, status: CateringInquiryStatus) => {
    if (!token) return;
    const res = await fetch(`/api/staff/catering/${encodeURIComponent(inquiryCode)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      const data = await res.json();
      setCateringInquiries((prev) =>
        prev.map((c) => (c.inquiryCode === inquiryCode ? data.inquiry : c))
      );
    }
  };

  const handleToggleMenuAvailability = async (row: StaffMenuRow) => {
    if (!token) return;
    const res = await fetch(`/api/staff/menu/${encodeURIComponent(row.id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ available: !row.available }),
    });
    if (res.ok) {
      const data = await res.json();
      setMenuRows((prev) =>
        prev.map((m) =>
          m.id === row.id ? { ...m, available: data.menuState.available } : m
        )
      );
      onMenuUpdated();
    }
  };

  const handleSaveMenuPrice = async (row: StaffMenuRow) => {
    if (!token) return;
    const parsed = Number(priceDrafts[row.id]);
    if (!Number.isFinite(parsed) || parsed < 100) return;

    const res = await fetch(`/api/staff/menu/${encodeURIComponent(row.id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ price: Math.round(parsed) }),
    });
    if (res.ok) {
      const data = await res.json();
      setMenuRows((prev) =>
        prev.map((m) => (m.id === row.id ? { ...m, price: data.menuState.price } : m))
      );
      setPriceDrafts((prev) => {
        const next = { ...prev };
        delete next[row.id];
        return next;
      });
      onMenuUpdated();
    }
  };

  const handleAcknowledgeAlerts = async () => {
    if (!token) return;
    await fetch('/api/staff/alerts/acknowledge', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    setAlerts((prev) => prev.map((a) => ({ ...a, acknowledged: true })));
    prevUnackRef.current = 0;
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSavingSettings(true);
    setSettingsSaved(false);
    try {
      const res = await fetch('/api/staff/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(alertSettings),
      });
      if (res.ok) {
        const data = await res.json();
        setAlertSettings(data.alertSettings);
        setSettingsSaved(true);
        window.setTimeout(() => setSettingsSaved(false), 2000);
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSendTestAlert = async () => {
    if (!token) return;
    setSendingTest(true);
    setTestFeedback('');
    try {
      const res = await fetch('/api/staff/alerts/test', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) {
        if (data.outboundNotifications) {
          setOutboundNotifications(data.outboundNotifications);
        }
        if (data.channelStatus) {
          setChannelStatus(data.channelStatus);
        }
        setTestFeedback('Test dispatch logged below across enabled channels.');
        window.setTimeout(() => setTestFeedback(''), 3500);
      }
    } finally {
      setSendingTest(false);
    }
  };

  const unreadAlertCount = alerts.filter((a) => !a.acknowledged).length;
  const activeOrders = orders.filter((o) => o.kitchenStatus !== 'completed');
  const displayedOrders = orderFilter === 'active' ? activeOrders : orders;
  const todayRevenue = orders
    .filter((o) => o.paymentStatus === 'paid')
    .reduce((sum, o) => sum + o.total, 0);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Embassy Food Canteen Staff and Kitchen Portal"
    >
      <div className="modal-rise-in w-full max-w-5xl h-full sm:h-[90vh] bg-[#FAF5EC] sm:rounded-[12px] border border-[rgba(29,25,23,0.16)] flex flex-col overflow-hidden min-w-0">
            {/* Header */}
            <div className="px-5 py-4 bg-[#141715] text-white flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <ChefHat className="w-5 h-5 text-[#74B898] shrink-0" aria-hidden="true" />
                <div>
                  <h2 className="font-display text-lg font-semibold leading-tight">
                    Jaleyemi Kitchen & Staff Portal
                  </h2>
                  <p className="text-xs text-[#C7CBC8]">
                    Embassy Food Canteen · Persistent Operations Console
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {token && (
                  <>
                    <button
                      type="button"
                      onClick={() => fetchDashboard(false)}
                      disabled={refreshing}
                      aria-label="Refresh dashboard"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/18 text-xs font-medium text-white transition-colors cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                      <span className="hidden sm:inline">Refresh</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setToken(null)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/18 text-xs font-medium text-white transition-colors cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Lock</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close staff portal"
                  className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-[#C7CBC8] hover:text-white hover:bg-white/12 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {!token ? (
              <div className="flex-1 flex items-center justify-center p-6">
                <div className="w-full max-w-md bg-white border border-[#141715]/10 rounded-xl p-6 sm:p-8 space-y-5">
                  <div className="w-11 h-11 rounded-lg bg-[#0E5A36]/10 text-[#0E5A36] flex items-center justify-center">
                    <Lock className="w-5 h-5" />
                  </div>

                  {needsSetup ? (
                    <>
                      <div>
                        <h3 className="font-display text-2xl font-semibold text-[#141715]">
                          Set Kitchen Staff Passcode
                        </h3>
                        <p className="text-sm text-[#525954] mt-1.5 leading-relaxed">
                          Create the initial manager passcode for Embassy Food Canteen. Once saved,
                          only authorized staff with this passcode can open orders and reservations.
                        </p>
                      </div>

                      <form onSubmit={handleSetupSubmit} className="space-y-4">
                        <div>
                          <label htmlFor="setup-pass" className="block text-xs font-semibold text-[#141715] mb-1.5">
                            Choose Staff Passcode (min. 4 characters)
                          </label>
                          <input
                            id="setup-pass"
                            type="password"
                            required
                            value={passcodeInput}
                            onChange={(e) => setPasscodeInput(e.target.value)}
                            placeholder="Enter new passcode"
                            className="w-full px-3.5 py-2.5 rounded-lg bg-[#FFFBF5] border border-[#141715]/15 text-sm focus:outline-none focus:border-[#0E5A36]"
                          />
                        </div>
                        <div>
                          <label htmlFor="confirm-pass" className="block text-xs font-semibold text-[#141715] mb-1.5">
                            Confirm Passcode
                          </label>
                          <input
                            id="confirm-pass"
                            type="password"
                            required
                            value={confirmPasscodeInput}
                            onChange={(e) => setConfirmPasscodeInput(e.target.value)}
                            placeholder="Re-enter passcode"
                            className="w-full px-3.5 py-2.5 rounded-lg bg-[#FFFBF5] border border-[#141715]/15 text-sm focus:outline-none focus:border-[#0E5A36]"
                          />
                        </div>
                        {authError && (
                          <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2.5">
                            {authError}
                          </p>
                        )}
                        <button
                          type="submit"
                          disabled={authLoading}
                          className="w-full py-2.5 px-4 min-h-[44px] rounded-lg bg-[#0E5A36] text-white text-sm font-medium hover:bg-[#0A4328] cursor-pointer disabled:opacity-60"
                        >
                          {authLoading ? 'Securing Portal...' : 'Claim & Open Kitchen Portal'}
                        </button>
                      </form>
                    </>
                  ) : (
                    <>
                      <div>
                        <h3 className="font-display text-2xl font-semibold text-[#141715]">
                          Staff Sign-In
                        </h3>
                        <p className="text-sm text-[#525954] mt-1.5">
                          Enter the Embassy Food Canteen staff passcode to manage incoming orders,
                          VIP reservations, and daily dish availability.
                        </p>
                      </div>

                      <form onSubmit={handleLoginSubmit} className="space-y-4">
                        <div>
                          <label htmlFor="login-pass" className="block text-xs font-semibold text-[#141715] mb-1.5">
                            Staff Passcode
                          </label>
                          <input
                            id="login-pass"
                            type="password"
                            required
                            value={passcodeInput}
                            onChange={(e) => setPasscodeInput(e.target.value)}
                            placeholder="Enter passcode"
                            className="w-full px-3.5 py-2.5 rounded-lg bg-[#FFFBF5] border border-[#141715]/15 text-sm focus:outline-none focus:border-[#0E5A36]"
                          />
                        </div>
                        {authError && (
                          <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2.5">
                            {authError}
                          </p>
                        )}
                        <button
                          type="submit"
                          disabled={authLoading}
                          className="w-full py-2.5 px-4 min-h-[44px] rounded-lg bg-[#0E5A36] text-white text-sm font-medium hover:bg-[#0A4328] cursor-pointer disabled:opacity-60"
                        >
                          {authLoading ? 'Verifying...' : 'Unlock Kitchen Dashboard'}
                        </button>
                      </form>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <>
                {/* Top Summary KPI Strip + Alert Banner */}
                <div className="px-5 py-3.5 bg-white border-b border-[#141715]/10 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-6 text-xs sm:text-sm">
                    <div>
                      <span className="text-[#525954]">Active Orders: </span>
                      <span className="font-mono font-semibold text-[#141715] tabular-nums">
                        {activeOrders.length}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#525954]">Bookings: </span>
                      <span className="font-mono font-semibold text-[#141715] tabular-nums">
                        {reservations.filter((r) => r.status !== 'cancelled').length}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#525954]">Verified Paid Sales: </span>
                      <span className="font-mono font-semibold text-[#0E5A36] tabular-nums">
                        {formatNaira(todayRevenue)}
                      </span>
                    </div>
                  </div>

                  {unreadAlertCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('alerts');
                        handleAcknowledgeAlerts();
                      }}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#9A6B2F]/12 text-[#7A511D] text-xs font-semibold hover:bg-[#9A6B2F]/20 transition-colors cursor-pointer"
                    >
                      <Bell className="w-3.5 h-3.5" />
                      <span className="tabular-nums">
                        {unreadAlertCount} New Kitchen {unreadAlertCount === 1 ? 'Alert' : 'Alerts'}
                      </span>
                    </button>
                  )}
                </div>

                {/* Navigation Tabs */}
                <div className="px-5 pt-3 bg-white border-b border-[#141715]/10 flex items-center gap-2 overflow-x-auto">
                  {[
                    { id: 'orders', label: `Kitchen Queue (${orders.length})`, Icon: ChefHat },
                    {
                      id: 'reservations',
                      label: `Reservations (${reservations.length})`,
                      Icon: CalendarCheck,
                    },
                    {
                      id: 'catering',
                      label: `Catering (${cateringInquiries.length})`,
                      Icon: UtensilsCrossed,
                    },
                    { id: 'menu', label: 'Menu Stock & Prices', Icon: Utensils },
                    {
                      id: 'alerts',
                      label: unreadAlertCount > 0 ? `Alerts (${unreadAlertCount})` : 'Alerts & Setup',
                      Icon: Settings,
                    },
                  ].map(({ id, label, Icon }) => {
                    const active = activeTab === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setActiveTab(id as typeof activeTab)}
                        className={`inline-flex items-center gap-2 px-3.5 py-2.5 text-xs sm:text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'border-[#0E5A36] text-[#0E5A36]'
                            : 'border-transparent text-[#525954] hover:text-[#141715]'
                        }`}
                      >
                        <Icon className="w-4 h-4" aria-hidden="true" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Main Content Area */}
                <div className="flex-1 overflow-y-auto p-5">
                  {activeTab === 'orders' && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-4">
                        <div className="inline-flex p-1 rounded-lg bg-[#F9EFE2]">
                          <button
                            type="button"
                            onClick={() => setOrderFilter('active')}
                            className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                              orderFilter === 'active' ? 'bg-white text-[#141715] shadow-xs' : 'text-[#525954]'
                            }`}
                          >
                            Active Queue ({activeOrders.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setOrderFilter('all')}
                            className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                              orderFilter === 'all' ? 'bg-white text-[#141715] shadow-xs' : 'text-[#525954]'
                            }`}
                          >
                            All Orders ({orders.length})
                          </button>
                        </div>
                      </div>

                      {displayedOrders.length === 0 ? (
                        <div className="bg-white border border-[#141715]/10 rounded-xl p-10 text-center text-sm text-[#525954]">
                          No orders in this queue right now.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                          {displayedOrders.map((order) => {
                            const waHref = buildSafeWhatsAppUrl(
                              order.customerPhone,
                              `Hello ${order.customerName}, your Embassy Food Canteen order (${order.orderCode}) is now: ${order.kitchenStatus.toUpperCase()}.`
                            );
                            return (
                              <div
                                key={order.orderCode}
                                className="bg-white border border-[#141715]/10 rounded-xl p-5 space-y-4"
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div>
                                    <p className="font-mono text-xs text-[#525954] tabular-nums">
                                      {order.orderCode} · {order.fulfillmentType.toUpperCase()}
                                    </p>
                                    <h3 className="font-display text-lg font-semibold text-[#141715]">
                                      {order.customerName}
                                    </h3>
                                    <p className="text-xs text-[#525954] tabular-nums">
                                      {order.customerPhone}
                                      {order.deliveryAddress ? ` · ${order.deliveryAddress}` : ''}
                                      {order.tableReservationCode
                                        ? ` · Table ${order.tableReservationCode}`
                                        : ''}
                                    </p>
                                  </div>
                                  <div className="text-right shrink-0">
                                    <span className="font-mono text-base font-semibold text-[#141715] tabular-nums block">
                                      {formatNaira(order.total)}
                                    </span>
                                    <span
                                      className={`text-[11px] font-semibold ${
                                        order.paymentStatus === 'paid'
                                          ? 'text-[#0E5A36]'
                                          : 'text-[#9A6B2F]'
                                      }`}
                                    >
                                      {order.paymentStatus === 'paid'
                                        ? 'Paid'
                                        : order.paymentStatus === 'pending_transfer'
                                          ? 'Verify Transfer'
                                          : 'Pay on Arrival'}
                                    </span>
                                  </div>
                                </div>

                                <div className="p-3 rounded-lg bg-[#FFFBF5] text-xs space-y-1.5">
                                  {order.items.map((line, i) => (
                                    <div key={`${line.id}-${i}`} className="flex justify-between gap-2">
                                      <span className="text-[#141715]">
                                        <strong className="font-mono tabular-nums">{line.quantity}×</strong>{' '}
                                        {line.name}
                                        {line.selectedOptions.length > 0 && (
                                          <span className="text-[#525954]">
                                            {' '}
                                            ({line.selectedOptions.map((o) => o.choiceLabel).join(', ')})
                                          </span>
                                        )}
                                      </span>
                                      <span className="font-mono text-[#525954] tabular-nums shrink-0">
                                        {formatNaira(line.unitPrice * line.quantity)}
                                      </span>
                                    </div>
                                  ))}
                                </div>

                                {/* Kitchen Stage Stepper */}
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {KITCHEN_FLOW.map((step) => {
                                    const isCurrent = order.kitchenStatus === step.status;
                                    return (
                                      <button
                                        key={step.status}
                                        type="button"
                                        onClick={() =>
                                          handleUpdateOrder(order.orderCode, {
                                            kitchenStatus: step.status,
                                          })
                                        }
                                        className={`px-2.5 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer ${
                                          isCurrent
                                            ? 'bg-[#0E5A36] text-white'
                                            : 'bg-[#F9EFE2] text-[#525954] hover:text-[#141715]'
                                        }`}
                                      >
                                        {step.label}
                                      </button>
                                    );
                                  })}
                                </div>

                                <div className="pt-2 border-t border-[#141715]/8 flex flex-wrap items-center justify-between gap-2">
                                  {order.paymentStatus !== 'paid' ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleUpdateOrder(order.orderCode, { paymentStatus: 'paid' })
                                      }
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#0E5A36]/30 text-xs font-medium text-[#0E5A36] hover:bg-[#0E5A36]/8 cursor-pointer"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      Mark Payment Received
                                    </button>
                                  ) : (
                                    <span className="text-xs text-[#525954]">
                                      Ref: <span className="font-mono">{order.paymentReference}</span>
                                    </span>
                                  )}

                                  {waHref && (
                                    <a
                                      href={waHref}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F9EFE2] text-xs font-medium text-[#141715] hover:bg-[#E2DDD3] transition-colors"
                                    >
                                      <MessageSquare className="w-3.5 h-3.5 text-[#0E5A36]" />
                                      WhatsApp Customer
                                    </a>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {activeTab === 'reservations' && (
                    <div className="space-y-3">
                      {reservations.map((res) => {
                        const waHref = buildSafeWhatsAppUrl(
                          res.guestPhone,
                          `Hello ${res.guestName}, your Embassy Food Canteen table reservation (${res.bookingCode}) for ${res.date} at ${res.timeSlot} is ${res.status}.`
                        );
                        return (
                          <div
                            key={res.bookingCode}
                            className="bg-white border border-[#141715]/10 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                          >
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2 text-xs text-[#525954]">
                                <span className="font-mono text-[#141715] font-medium">
                                  {res.bookingCode}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="capitalize font-medium text-[#0E5A36]">
                                  {res.zone.replace('-', ' ')}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">
                                  {res.date} at {res.timeSlot}
                                </span>
                              </div>
                              <h3 className="font-display text-lg font-semibold text-[#141715]">
                                {res.guestName} · {res.partySize} Guests
                              </h3>
                              <p className="text-xs text-[#525954]">
                                {res.guestPhone}
                                {res.occasion ? ` · ${res.occasion}` : ''}
                                {res.specialRequests ? ` · "${res.specialRequests}"` : ''}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              {(['confirmed', 'seated', 'completed', 'cancelled'] as ReservationStatus[]).map(
                                (st) => (
                                  <button
                                    key={st}
                                    type="button"
                                    onClick={() =>
                                      handleUpdateReservation(res.bookingCode, { status: st })
                                    }
                                    className={`px-3 py-1.5 rounded text-xs font-medium capitalize cursor-pointer ${
                                      res.status === st
                                        ? st === 'cancelled'
                                          ? 'bg-red-700 text-white'
                                          : 'bg-[#0E5A36] text-white'
                                        : 'bg-[#F9EFE2] text-[#525954] hover:text-[#141715]'
                                    }`}
                                  >
                                    {st}
                                  </button>
                                )
                              )}
                              {waHref && (
                                <a
                                  href={waHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-3 py-1.5 rounded border border-[#141715]/15 text-xs font-medium text-[#141715] hover:bg-[#F9EFE2]"
                                >
                                  WhatsApp
                                </a>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {activeTab === 'catering' && (
                    <div className="space-y-3">
                      {cateringInquiries.length === 0 ? (
                        <div className="bg-white border border-[#141715]/10 rounded-xl p-10 text-center text-sm text-[#525954]">
                          No office or event catering inquiries yet.
                        </div>
                      ) : (
                        cateringInquiries.map((inq) => {
                          const waHref = buildSafeWhatsAppUrl(
                            inq.contactPhone,
                            `Hello ${inq.contactName}, regarding your Embassy Food Canteen catering quote (${inq.inquiryCode}) for ${inq.eventDate} — Est. ${formatNaira(inq.estimatedTotal)}.`
                          );
                          return (
                            <div
                              key={inq.inquiryCode}
                              className="bg-white border border-[#141715]/10 rounded-xl p-5 space-y-3"
                            >
                              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                                <div className="space-y-1">
                                  <p className="font-mono text-xs text-[#525954] tabular-nums">
                                    {inq.inquiryCode} · {inq.eventType} · {inq.guestCount} Guests
                                  </p>
                                  <h3 className="font-display text-lg font-semibold text-[#141715]">
                                    {inq.organizationName} ({inq.contactName})
                                  </h3>
                                  <p className="text-xs text-[#525954]">
                                    {inq.contactPhone} · {inq.eventDate} at {inq.serviceTime} ·{' '}
                                    {inq.fulfillmentMode === 'delivery'
                                      ? `Deliver to: ${inq.venueAddress}`
                                      : 'Jaleyemi Kitchen Pickup'}
                                  </p>
                                </div>
                                <span className="font-mono text-base font-semibold text-[#B81D2B] tabular-nums shrink-0">
                                  {formatNaira(inq.estimatedTotal)}
                                </span>
                              </div>

                              <div className="p-3 rounded-lg bg-[#FFFBF5] text-xs space-y-1">
                                {inq.items.map((line, i) => (
                                  <div key={`${line.packageId}-${i}`} className="flex justify-between gap-2">
                                    <span className="text-[#141715]">
                                      <strong className="font-mono tabular-nums">{line.quantity}×</strong>{' '}
                                      {line.name}
                                    </span>
                                    <span className="font-mono text-[#525954] tabular-nums shrink-0">
                                      {formatNaira(line.unitPrice * line.quantity)}
                                    </span>
                                  </div>
                                ))}
                                {inq.notes && (
                                  <p className="text-[#0E5A36] pt-1">Note: {inq.notes}</p>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                {(['pending', 'quoted', 'confirmed', 'completed', 'cancelled'] as CateringInquiryStatus[]).map(
                                  (st) => (
                                    <button
                                      key={st}
                                      type="button"
                                      onClick={() => handleUpdateCatering(inq.inquiryCode, st)}
                                      className={`px-3 py-1.5 rounded text-xs font-medium capitalize cursor-pointer ${
                                        inq.status === st
                                          ? st === 'cancelled'
                                            ? 'bg-red-700 text-white'
                                            : 'bg-[#0E5A36] text-white'
                                          : 'bg-[#F9EFE2] text-[#525954] hover:text-[#141715]'
                                      }`}
                                    >
                                      {st}
                                    </button>
                                  )
                                )}
                                {waHref && (
                                  <a
                                    href={waHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-3 py-1.5 rounded border border-[#141715]/15 text-xs font-medium text-[#141715] hover:bg-[#F9EFE2]"
                                  >
                                    WhatsApp Host
                                  </a>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}

                  {activeTab === 'menu' && (
                    <div className="bg-white border border-[#141715]/10 rounded-xl divide-y divide-[#141715]/8">
                      {menuRows.map((row) => {
                        const draftValue = priceDrafts[row.id] ?? String(row.price);
                        const isDirty =
                          priceDrafts[row.id] !== undefined &&
                          Number(priceDrafts[row.id]) !== row.price;

                        return (
                          <div
                            key={row.id}
                            className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                          >
                            <div>
                              <p className="text-xs text-[#525954]">{row.categoryLabel}</p>
                              <h4 className="font-display text-base font-semibold text-[#141715]">
                                {row.name}
                              </h4>
                            </div>

                            <div className="flex flex-wrap items-center gap-3">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs text-[#525954]">₦</span>
                                <input
                                  type="number"
                                  min={100}
                                  step={100}
                                  value={draftValue}
                                  onChange={(e) =>
                                    setPriceDrafts((prev) => ({ ...prev, [row.id]: e.target.value }))
                                  }
                                  aria-label={`Price for ${row.name}`}
                                  className="w-24 px-2.5 py-1.5 rounded-lg bg-[#FFFBF5] border border-[#141715]/15 font-mono text-xs tabular-nums focus:outline-none focus:border-[#0E5A36]"
                                />
                                {isDirty && (
                                  <button
                                    type="button"
                                    onClick={() => handleSaveMenuPrice(row)}
                                    className="px-2.5 py-1.5 rounded-lg bg-[#0E5A36] text-white text-xs font-medium cursor-pointer"
                                  >
                                    Save
                                  </button>
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={() => handleToggleMenuAvailability(row)}
                                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium min-w-[104px] transition-colors cursor-pointer ${
                                  row.available
                                    ? 'bg-[#0E5A36]/10 text-[#0E5A36] hover:bg-[#0E5A36]/20'
                                    : 'bg-red-100 text-red-800 hover:bg-red-200'
                                }`}
                              >
                                {row.available ? 'In Stock' : 'Sold Out'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {activeTab === 'alerts' && (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                      {/* Alert Notification Settings & Channel Config */}
                      <form
                        onSubmit={handleSaveSettings}
                        className="lg:col-span-5 bg-white border border-[#141715]/10 rounded-xl p-5 space-y-4 h-fit"
                      >
                        <h3 className="font-display text-lg font-semibold text-[#141715]">
                          Outbound Kitchen & Guest Alerts
                        </h3>

                        {/* Server Provider Readiness */}
                        <div className="p-3.5 rounded-lg bg-[#FFFBF5] border border-[#141715]/10 space-y-2 text-xs">
                          <p className="font-semibold text-[#141715]">
                            Provider Credentials (Server Env)
                          </p>
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[#525954]">
                              <Smartphone className="w-3.5 h-3.5 text-[#0E5A36]" />
                              Termii SMS (Nigeria)
                            </span>
                            <span
                              className={`font-medium ${
                                channelStatus.smsConfigured ? 'text-[#0E5A36]' : 'text-[#9A6B2F]'
                              }`}
                            >
                              {channelStatus.smsConfigured ? 'Connected' : 'Needs TERMII_API_KEY'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[#525954]">
                              <CreditCard className="w-3.5 h-3.5 text-[#0E5A36]" />
                              Paystack Checkout &amp; Webhook
                            </span>
                            <span
                              className={`font-medium ${
                                channelStatus.paystackConfigured ? 'text-[#0E5A36]' : 'text-[#9A6B2F]'
                              }`}
                            >
                              {channelStatus.paystackConfigured
                                ? 'Connected'
                                : 'Needs PAYSTACK_SECRET_KEY'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[#525954]">
                              <MessageSquare className="w-3.5 h-3.5 text-[#0E5A36]" />
                              WhatsApp Cloud API
                            </span>
                            <span
                              className={`font-medium ${
                                channelStatus.whatsappConfigured ? 'text-[#0E5A36]' : 'text-[#9A6B2F]'
                              }`}
                            >
                              {channelStatus.whatsappConfigured
                                ? 'Connected'
                                : 'Needs Meta Token'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[#525954]">
                              <MessageSquare className="w-3.5 h-3.5 text-[#0E5A36]" />
                              WhatsApp Two-Way Webhook
                            </span>
                            <span
                              className={`font-medium ${
                                channelStatus.whatsappWebhookConfigured
                                  ? 'text-[#0E5A36]'
                                  : 'text-[#9A6B2F]'
                              }`}
                            >
                              {channelStatus.whatsappWebhookConfigured
                                ? 'Ready'
                                : 'Needs WHATSAPP_VERIFY_TOKEN'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[#525954]">
                              <Mail className="w-3.5 h-3.5 text-[#0E5A36]" />
                              Resend Email
                            </span>
                            <span
                              className={`font-medium ${
                                channelStatus.emailConfigured ? 'text-[#0E5A36]' : 'text-[#9A6B2F]'
                              }`}
                            >
                              {channelStatus.emailConfigured
                                ? 'Connected'
                                : 'Needs RESEND_API_KEY'}
                            </span>
                          </div>

                          <div className="pt-2 mt-2 border-t border-[#141715]/10 space-y-1.5">
                            <p className="font-semibold text-[#141715]">
                              Webhook Callback URLs
                            </p>
                            {[
                              {
                                id: 'paystack' as const,
                                label: 'Paystack',
                                path: '/api/payments/paystack-webhook',
                              },
                              {
                                id: 'whatsapp' as const,
                                label: 'WhatsApp',
                                path: '/api/whatsapp/webhook',
                              },
                            ].map((wh) => {
                              const fullUrl =
                                typeof window !== 'undefined'
                                  ? `${window.location.origin}${wh.path}`
                                  : wh.path;
                              const isCopied = copiedWebhook === wh.id;
                              return (
                                <div
                                  key={wh.id}
                                  className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded border border-[#141715]/10"
                                >
                                  <div className="min-w-0">
                                    <span className="text-[11px] font-medium text-[#141715] block">
                                      {wh.label} Webhook
                                    </span>
                                    <span className="font-mono text-[11px] text-[#525954] block truncate">
                                      {wh.path}
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigator.clipboard?.writeText(fullUrl);
                                      setCopiedWebhook(wh.id);
                                      window.setTimeout(() => setCopiedWebhook(null), 1800);
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#F9EFE2] text-[11px] font-medium text-[#141715] hover:bg-[#E2DDD3] cursor-pointer shrink-0"
                                  >
                                    {isCopied ? (
                                      <Check className="w-3 h-3 text-[#0E5A36]" />
                                    ) : (
                                      <Copy className="w-3 h-3" />
                                    )}
                                    {isCopied ? 'Copied' : 'Copy'}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        <div>
                          <label htmlFor="kw-wa" className="block text-xs font-semibold text-[#141715] mb-1.5">
                            Kitchen Dispatch SMS / WhatsApp Line
                          </label>
                          <input
                            id="kw-wa"
                            type="tel"
                            value={alertSettings.kitchenWhatsapp}
                            onChange={(e) =>
                              setAlertSettings((s) => ({ ...s, kitchenWhatsapp: e.target.value }))
                            }
                            className="w-full px-3 py-2 rounded-lg bg-[#FFFBF5] border border-[#141715]/15 text-sm tabular-nums focus:outline-none focus:border-[#0E5A36]"
                          />
                        </div>

                        <div>
                          <label htmlFor="kw-email" className="block text-xs font-semibold text-[#141715] mb-1.5">
                            Manager Alert Email
                          </label>
                          <input
                            id="kw-email"
                            type="email"
                            value={alertSettings.kitchenEmail}
                            onChange={(e) =>
                              setAlertSettings((s) => ({ ...s, kitchenEmail: e.target.value }))
                            }
                            className="w-full px-3 py-2 rounded-lg bg-[#FFFBF5] border border-[#141715]/15 text-sm focus:outline-none focus:border-[#0E5A36]"
                          />
                        </div>

                        <div className="space-y-2">
                          <label className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-[#FFFBF5] cursor-pointer">
                            <span className="text-xs font-medium text-[#141715]">
                              Send SMS Alerts (Termii)
                            </span>
                            <input
                              type="checkbox"
                              checked={alertSettings.smsEnabled}
                              onChange={(e) =>
                                setAlertSettings((s) => ({ ...s, smsEnabled: e.target.checked }))
                              }
                              className="accent-[#0E5A36]"
                            />
                          </label>

                          <label className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-[#FFFBF5] cursor-pointer">
                            <span className="text-xs font-medium text-[#141715]">
                              Send WhatsApp Cloud Alerts
                            </span>
                            <input
                              type="checkbox"
                              checked={alertSettings.whatsappEnabled}
                              onChange={(e) =>
                                setAlertSettings((s) => ({
                                  ...s,
                                  whatsappEnabled: e.target.checked,
                                }))
                              }
                              className="accent-[#0E5A36]"
                            />
                          </label>

                          <label className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-[#FFFBF5] cursor-pointer">
                            <span className="text-xs font-medium text-[#141715]">
                              Send Email Receipts & Kitchen Notices
                            </span>
                            <input
                              type="checkbox"
                              checked={alertSettings.emailEnabled}
                              onChange={(e) =>
                                setAlertSettings((s) => ({ ...s, emailEnabled: e.target.checked }))
                              }
                              className="accent-[#0E5A36]"
                            />
                          </label>

                          <label className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-[#FFFBF5] cursor-pointer">
                            <span className="text-xs font-medium text-[#141715]">
                              Auto-Notify Customers on Ready / Dispatch
                            </span>
                            <input
                              type="checkbox"
                              checked={alertSettings.notifyCustomerOnStatus}
                              onChange={(e) =>
                                setAlertSettings((s) => ({
                                  ...s,
                                  notifyCustomerOnStatus: e.target.checked,
                                }))
                              }
                              className="accent-[#0E5A36]"
                            />
                          </label>

                          <label className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-[#FFFBF5] cursor-pointer">
                            <span className="inline-flex items-center gap-2 text-xs font-medium text-[#141715]">
                              {alertSettings.soundEnabled ? (
                                <Volume2 className="w-4 h-4 text-[#0E5A36]" />
                              ) : (
                                <VolumeX className="w-4 h-4 text-[#525954]" />
                              )}
                              Play Browser Chime on New Order
                            </span>
                            <input
                              type="checkbox"
                              checked={alertSettings.soundEnabled}
                              onChange={(e) =>
                                setAlertSettings((s) => ({ ...s, soundEnabled: e.target.checked }))
                              }
                              className="accent-[#0E5A36]"
                            />
                          </label>
                        </div>

                        <div className="space-y-2 pt-1">
                          <button
                            type="submit"
                            disabled={savingSettings}
                            className="w-full py-2.5 rounded-lg bg-[#0E5A36] text-white text-xs font-medium hover:bg-[#0A4328] cursor-pointer disabled:opacity-60"
                          >
                            {settingsSaved
                              ? 'Settings Saved'
                              : savingSettings
                                ? 'Saving...'
                                : 'Save Alert Preferences'}
                          </button>

                          <button
                            type="button"
                            onClick={handleSendTestAlert}
                            disabled={sendingTest}
                            className="w-full py-2.5 rounded-lg border border-[#141715]/15 bg-[#FFFBF5] text-[#141715] text-xs font-medium hover:bg-[#F9EFE2] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                          >
                            <Send className="w-3.5 h-3.5 text-[#B81D2B]" />
                            {sendingTest ? 'Dispatching Test Alert...' : 'Send Test Kitchen Alert'}
                          </button>

                          {testFeedback && (
                            <p className="text-[11px] text-[#0E5A36] font-medium text-center">
                              {testFeedback}
                            </p>
                          )}
                        </div>
                      </form>

                      {/* Feeds Column */}
                      <div className="lg:col-span-7 space-y-6">
                        {/* Live Alert Log */}
                        <div className="bg-white border border-[#141715]/10 rounded-xl p-5 space-y-4">
                          <div className="flex items-center justify-between gap-3">
                            <h3 className="font-display text-lg font-semibold text-[#141715]">
                              Incoming Kitchen & Booking Feed
                            </h3>
                            {unreadAlertCount > 0 && (
                              <button
                                type="button"
                                onClick={handleAcknowledgeAlerts}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F9EFE2] text-xs font-medium text-[#141715] hover:bg-[#E2DDD3] cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Acknowledge All
                              </button>
                            )}
                          </div>

                          {alerts.length === 0 ? (
                            <p className="text-sm text-[#525954] py-4 text-center">
                              New orders, bank transfer confirmations, and table bookings will appear
                              here in real time.
                            </p>
                          ) : (
                            <div className="divide-y divide-[#141715]/8 max-h-60 overflow-y-auto pr-1">
                              {alerts.map((alert) => (
                                <div key={alert.id} className="py-3 flex items-start justify-between gap-3">
                                  <div>
                                    <p className="text-xs font-semibold text-[#141715]">
                                      {alert.title}{' '}
                                      {!alert.acknowledged && (
                                        <span className="text-[#B81D2B] ml-1">· Unread</span>
                                      )}
                                    </p>
                                    <p className="text-xs text-[#525954] mt-0.5">{alert.message}</p>
                                    <p className="text-[11px] font-mono text-[#525954] mt-1 tabular-nums">
                                      {new Date(alert.createdAt).toLocaleTimeString()} · {alert.customerPhone}
                                    </p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Outbound SMS, WhatsApp & Email Dispatch Log */}
                        <div className="bg-white border border-[#141715]/10 rounded-xl p-5 space-y-4">
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <h3 className="font-display text-lg font-semibold text-[#141715]">
                                Outbound Dispatch Log
                              </h3>
                              <p className="text-xs text-[#525954]">
                                Automatic Termii SMS, WhatsApp Cloud & Resend email audit trail
                              </p>
                            </div>
                            <span className="font-mono text-xs text-[#525954] tabular-nums">
                              {outboundNotifications.length} dispatches
                            </span>
                          </div>

                          {outboundNotifications.length === 0 ? (
                            <p className="text-sm text-[#525954] py-4 text-center">
                              Place an order, confirm a table booking, or click “Send Test Kitchen
                              Alert” to verify outbound SMS, WhatsApp, and email dispatches.
                            </p>
                          ) : (
                            <div className="divide-y divide-[#141715]/8 max-h-72 overflow-y-auto pr-1">
                              {outboundNotifications.map((entry) => (
                                <div key={entry.id} className="py-3 space-y-1">
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                    <span className="font-semibold text-[#141715]">
                                      {entry.provider} <span aria-hidden="true">·</span>{' '}
                                      <span className="capitalize">{entry.recipientRole}</span>{' '}
                                      <span className="font-mono text-[#525954]">
                                        ({entry.recipientContact})
                                      </span>
                                    </span>
                                    <span
                                      className={`font-medium ${
                                        entry.status === 'sent'
                                          ? 'text-[#0E5A36]'
                                          : entry.status === 'failed'
                                            ? 'text-red-700'
                                            : 'text-[#9A6B2F]'
                                      }`}
                                    >
                                      {entry.status === 'sent'
                                        ? 'Sent'
                                        : entry.status === 'failed'
                                          ? 'Failed'
                                          : 'Awaiting API Key'}
                                    </span>
                                  </div>
                                  <p className="text-xs text-[#525954] line-clamp-2">
                                    {entry.messagePreview}
                                  </p>
                                  <p className="text-[11px] font-mono text-[#525954] tabular-nums">
                                    {new Date(entry.createdAt).toLocaleTimeString()} · Ref{' '}
                                    {entry.referenceCode}
                                    {entry.errorDetail ? ` · ${entry.errorDetail}` : ''}
                                  </p>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
      </div>
    </div>
  );
}
