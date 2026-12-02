import { BellRing, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import CartAndPaymentDrawer from './components/CartAndPaymentDrawer';
import CateringBuilderSection from './components/CateringBuilderSection';
import CustomerTestimonialsSection from './components/CustomerTestimonialsSection';
import DigitalMenuSection from './components/DigitalMenuSection';
import DiningAndStorySection from './components/DiningAndStorySection';
import FrequentlyAskedQuestionsSection from './components/FrequentlyAskedQuestionsSection';
import HeroSection from './components/HeroSection';
import LocationAndFooter from './components/LocationAndFooter';
import Navbar from './components/Navbar';
import OfflineIndicator from './components/OfflineIndicator';
import ReservationSection from './components/ReservationSection';
import StaffDashboardModal from './components/StaffDashboardModal';
import { MENU_ITEMS } from './data/embassyData';
import type {
  CartItem,
  DiningZone,
  KitchenOrderStatus,
  MenuItem,
  OrderRecord,
  ReservationRecord,
  SelectedOption,
} from './types/canteen';
import {
  type NotificationPermissionState,
  dispatchOrderStatusNotification,
  getBrowserNotificationState,
  getKitchenStatusNotificationCopy,
  registerOrderServiceWorker,
  requestBrowserNotificationPermission,
} from './utils/orderNotifications';

const CART_STORAGE_KEY = 'embassy_osogbo_bag_v1';
const WATCHED_ORDERS_STORAGE_KEY = 'embassy_watched_orders_v1';

interface LiveOrderBanner {
  orderCode: string;
  title: string;
  message: string;
}

function buildCartKey(
  itemId: string,
  options: SelectedOption[],
  note?: string
): string {
  const optIds = options
    .map((o) => `${o.groupId}:${o.choiceId}`)
    .sort()
    .join('|');
  return `${itemId}__${optIds}__${(note || '').trim()}`;
}

export default function App() {
  const [menuItems, setMenuItems] = useState<MenuItem[]>(MENU_ITEMS);
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  const [watchedOrders, setWatchedOrders] = useState<Record<string, KitchenOrderStatus>>(() => {
    try {
      const saved = localStorage.getItem(WATCHED_ORDERS_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as Record<string, KitchenOrderStatus>) : {};
    } catch {
      return {};
    }
  });
  const watchedOrdersRef = useRef(watchedOrders);
  watchedOrdersRef.current = watchedOrders;

  const [latestOrderUpdates, setLatestOrderUpdates] = useState<Record<string, OrderRecord>>({});
  const [notificationPermission, setNotificationPermission] =
    useState<NotificationPermissionState>(() => getBrowserNotificationState());
  const [liveBanner, setLiveBanner] = useState<LiveOrderBanner | null>(null);
  const [externalTrackOrderCode, setExternalTrackOrderCode] = useState<string>('');

  const [cartOpen, setCartOpen] = useState(false);
  const [drawerInitialMode, setDrawerInitialMode] = useState<'bag' | 'track'>('bag');
  const [staffPortalOpen, setStaffPortalOpen] = useState(false);
  const [preferredZone, setPreferredZone] = useState<DiningZone>('main-hall');
  const [linkedReservationCode, setLinkedReservationCode] = useState('');
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  useEffect(() => {
    const currentUrl = window.location.origin + window.location.pathname;
    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = currentUrl;

    let ogUrl = document.querySelector<HTMLMetaElement>('meta[property="og:url"]');
    if (!ogUrl) {
      ogUrl = document.createElement('meta');
      ogUrl.setAttribute('property', 'og:url');
      document.head.appendChild(ogUrl);
    }
    ogUrl.content = currentUrl;
  }, []);

  const fetchLiveMenu = useCallback(async () => {
    try {
      const res = await fetch('/api/menu');
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.items)) {
        const liveItems = data.items as MenuItem[];
        setMenuItems(liveItems);
        const liveById = new Map(liveItems.map((m) => [m.id, m]));
        setCart((prevCart) =>
          prevCart.map((line) => {
            const freshMenu = liveById.get(line.menuItem.id);
            if (!freshMenu) return line;
            const syncedOptions = line.selectedOptions.map((opt) => {
              const liveChoice = freshMenu.optionGroups
                ?.find((g) => g.id === opt.groupId)
                ?.choices.find((c) => c.id === opt.choiceId);
              return liveChoice ? { ...opt, priceDelta: liveChoice.priceDelta } : opt;
            });
            const syncedUnitPrice = Math.max(
              0,
              freshMenu.price + syncedOptions.reduce((sum, o) => sum + o.priceDelta, 0)
            );
            return {
              ...line,
              menuItem: freshMenu,
              selectedOptions: syncedOptions,
              unitPrice: syncedUnitPrice,
            };
          })
        );
      }
    } catch {
      // Keep fallback MENU_ITEMS if offline
    }
  }, []);

  useEffect(() => {
    fetchLiveMenu();
  }, [fetchLiveMenu]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = (
      params.get('paystack_ref') ||
      params.get('trxref') ||
      params.get('reference') ||
      ''
    ).trim();
    if (!ref) return;

    params.delete('paystack_ref');
    params.delete('trxref');
    params.delete('reference');
    const remaining = params.toString();
    const cleanUrl = `${window.location.pathname}${remaining ? `?${remaining}` : ''}${window.location.hash}`;
    window.history.replaceState({}, document.title, cleanUrl);

    fetch('/api/payments/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reference: ref }),
    })
      .then((res) => res.json().then((body) => ({ ok: res.ok, body })))
      .then(({ ok, body }: { ok: boolean; body: { verified?: boolean; order?: OrderRecord; reservation?: ReservationRecord; error?: string } }) => {
        if (ok && body.verified && body.order) {
          const verifiedOrder = body.order;
          setLatestOrderUpdates((prev) => ({
            ...prev,
            [verifiedOrder.orderCode]: verifiedOrder,
          }));
          setLiveBanner({
            orderCode: verifiedOrder.orderCode,
            title: `Payment Verified · ${verifiedOrder.orderCode}`,
            message: 'Paystack payment confirmed. Jaleyemi Kitchen is preparing your meal.',
          });
          setExternalTrackOrderCode(verifiedOrder.orderCode);
          setDrawerInitialMode('track');
          setCartOpen(true);
        } else if (ok && body.verified && body.reservation) {
          setLiveBanner({
            orderCode: '',
            title: `VIP Deposit Paid · ${body.reservation.bookingCode}`,
            message: 'Your VIP Lounge dining credit is confirmed and linked to your table.',
          });
        } else if (body.error) {
          setLiveBanner({
            orderCode: '',
            title: 'Payment Verification Notice',
            message: body.error,
          });
        }
      })
      .catch(() => {
        setLiveBanner({
          orderCode: '',
          title: 'Payment Check Pending',
          message: 'Please click Verify Payment on your receipt or refresh your order code.',
        });
      });
  }, []);

  useEffect(() => {
    registerOrderServiceWorker();

    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const handleSwMessage = (event: MessageEvent) => {
      if (event.data?.type === 'OPEN_ORDER_TRACKER' && typeof event.data.orderCode === 'string') {
        setExternalTrackOrderCode(event.data.orderCode);
        setDrawerInitialMode('track');
        setCartOpen(true);
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(WATCHED_ORDERS_STORAGE_KEY, JSON.stringify(watchedOrders));
    } catch {
      // Ignore storage quota errors
    }
  }, [watchedOrders]);

  useEffect(() => {
    if (!liveBanner) return;
    const timer = window.setTimeout(() => {
      setLiveBanner(null);
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [liveBanner]);

  const handleToggleOrderWatch = useCallback(async (order: OrderRecord) => {
    const code = order.orderCode;
    const currentlyWatched = Boolean(watchedOrdersRef.current[code]);

    if (currentlyWatched) {
      setWatchedOrders((prev) => {
        const next = { ...prev };
        delete next[code];
        return next;
      });
      setLiveBanner((prev) => (prev?.orderCode === code ? null : prev));
      return;
    }

    await registerOrderServiceWorker();
    const permission = await requestBrowserNotificationPermission();
    setNotificationPermission(permission);

    setWatchedOrders((prev) => ({
      ...prev,
      [code]: order.kitchenStatus,
    }));
    setLatestOrderUpdates((prev) => ({
      ...prev,
      [code]: order,
    }));

    const statusCopy = getKitchenStatusNotificationCopy(
      code,
      order.kitchenStatus,
      order.fulfillmentType
    );

    await dispatchOrderStatusNotification(
      code,
      `Live Alerts On · ${code}`,
      `Current stage: ${statusCopy.title.split('·')[0].trim()}. We will notify you as Jaleyemi Kitchen updates your order.`
    );

    setLiveBanner({
      orderCode: code,
      title: `Status alerts enabled · ${code}`,
      message:
        permission === 'granted'
          ? 'Service worker and in-app alerts will fire at every kitchen stage.'
          : 'In-app live polling is active and will alert you here as your order advances.',
    });
  }, []);

  // Poll opted-in active orders every 5 seconds for live kitchen preparation changes
  useEffect(() => {
    const activeCodes = Object.entries(watchedOrders)
      .filter(([, status]) => status !== 'completed')
      .map(([code]) => code);

    if (activeCodes.length === 0) return;

    let cancelled = false;

    const pollWatchedOrders = async () => {
      for (const code of activeCodes) {
        if (cancelled) return;
        try {
          const res = await fetch(`/api/orders/${encodeURIComponent(code)}`);
          if (!res.ok) continue;
          const data = (await res.json()) as { order?: OrderRecord };
          const fresh = data.order;
          if (!fresh || cancelled) continue;

          setLatestOrderUpdates((prev) => ({
            ...prev,
            [code]: fresh,
          }));

          const prevStatus = watchedOrdersRef.current[code];
          if (prevStatus && fresh.kitchenStatus !== prevStatus) {
            setWatchedOrders((prev) => ({
              ...prev,
              [code]: fresh.kitchenStatus,
            }));

            const copy = getKitchenStatusNotificationCopy(
              code,
              fresh.kitchenStatus,
              fresh.fulfillmentType
            );
            await dispatchOrderStatusNotification(code, copy.title, copy.body);
            if (!cancelled) {
              setLiveBanner({
                orderCode: code,
                title: copy.title,
                message: copy.body,
              });
            }
          }
        } catch {
          // Ignore transient network errors while polling
        }
      }
    };

    const intervalId = window.setInterval(pollWatchedOrders, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [watchedOrders]);

  const handleAddToCart = (
    menuItem: MenuItem,
    quantity: number,
    selectedOptions: SelectedOption[],
    specialNote?: string
  ) => {
    const unitPrice = Math.max(
      0,
      menuItem.price + selectedOptions.reduce((sum, opt) => sum + opt.priceDelta, 0)
    );
    const cartKey = buildCartKey(menuItem.id, selectedOptions, specialNote);

    setCart((prev) => {
      const existing = prev.find((line) => line.cartKey === cartKey);
      if (existing) {
        return prev.map((line) =>
          line.cartKey === cartKey
            ? { ...line, quantity: Math.min(30, line.quantity + quantity) }
            : line
        );
      }
      return [
        ...prev,
        {
          cartKey,
          menuItem,
          quantity,
          selectedOptions,
          specialNote,
          unitPrice,
        },
      ];
    });
  };

  const handleUpdateQty = (cartKey: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((line) =>
          line.cartKey === cartKey
            ? { ...line, quantity: line.quantity + delta }
            : line
        )
        .filter((line) => line.quantity > 0)
    );
  };

  const handleRemoveItem = (cartKey: string) => {
    setCart((prev) => prev.filter((line) => line.cartKey !== cartKey));
  };

  const handleClearCart = () => {
    setCart([]);
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleReserveVip = () => {
    setPreferredZone('vip-lounge');
    scrollToSection('reservations');
  };

  const handleUseReservationInOrder = (bookingCode: string) => {
    setLinkedReservationCode(bookingCode);
    scrollToSection('menu');
  };

  const totalBagCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const totalBagSubtotal = cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF5EC] text-[#1D1917] min-w-0">
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <Navbar
        cartCount={totalBagCount}
        cartSubtotal={totalBagSubtotal}
        onOpenCart={() => {
          void fetchLiveMenu();
          setExternalTrackOrderCode('');
          setDrawerInitialMode('bag');
          setCartOpen(true);
        }}
      />

      <main className="flex-1 min-w-0">
        <HeroSection
          onBrowseMenu={() => scrollToSection('menu')}
          onQuickReserve={() => {
            setPreferredZone('main-hall');
            scrollToSection('reservations');
          }}
        />

        <DigitalMenuSection
          menuItems={menuItems}
          cart={cart}
          onAddToCart={handleAddToCart}
          onOpenCart={() => {
            void fetchLiveMenu();
            setExternalTrackOrderCode('');
            setDrawerInitialMode('bag');
            setCartOpen(true);
          }}
        />

        <DiningAndStorySection onReserveVip={handleReserveVip} />

        <CustomerTestimonialsSection />

        <FrequentlyAskedQuestionsSection />

        <ReservationSection
          preferredZone={preferredZone}
          onUseReservationInOrder={handleUseReservationInOrder}
        />

        <CateringBuilderSection />
      </main>

      <LocationAndFooter
        onOpenStaffPortal={() => setStaffPortalOpen(true)}
        onOpenOrderTracker={() => {
          setExternalTrackOrderCode('');
          setDrawerInitialMode('track');
          setCartOpen(true);
        }}
      />

      {/* Live Order Status Toast Notification (pure CSS animation) */}
      {liveBanner && (
        <div
          role="status"
          aria-live="polite"
          className={`panel-fade-in fixed inset-x-4 sm:inset-x-auto sm:right-5 sm:bottom-5 z-40 sm:w-[360px] bg-[#FFFDF9] border border-[#A61C24]/35 rounded-[12px] p-3.5 flex items-start gap-3 ${
            totalBagCount > 0 ? 'bottom-16 md:bottom-5' : 'bottom-4'
          }`}
        >
          <div className="w-8 h-8 rounded-[8px] bg-[#A61C24] text-white flex items-center justify-center shrink-0 mt-0.5">
            <BellRing className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[#1D1917] leading-snug">
              {liveBanner.title}
            </p>
            <p className="text-xs text-[#59504A] mt-0.5 leading-snug">
              {liveBanner.message}
            </p>
            {liveBanner.orderCode && (
              <div className="mt-2 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setExternalTrackOrderCode(liveBanner.orderCode);
                    setDrawerInitialMode('track');
                    setCartOpen(true);
                    setLiveBanner(null);
                  }}
                  className="text-xs font-semibold text-[#A61C24] hover:underline cursor-pointer"
                >
                  View Order Status
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setLiveBanner(null)}
            aria-label="Dismiss notification"
            className="w-8 h-8 inline-flex items-center justify-center rounded-[8px] text-[#59504A] hover:text-[#1D1917] hover:bg-[#F3EAD9] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <CartAndPaymentDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cart}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={handleClearCart}
        linkedReservationCode={linkedReservationCode}
        initialMode={drawerInitialMode}
        watchedOrders={watchedOrders}
        notificationPermission={notificationPermission}
        onToggleOrderWatch={handleToggleOrderWatch}
        latestOrderUpdates={latestOrderUpdates}
        externalTrackOrderCode={externalTrackOrderCode}
      />

      <StaffDashboardModal
        open={staffPortalOpen}
        onClose={() => setStaffPortalOpen(false)}
        onMenuUpdated={fetchLiveMenu}
      />

      <OfflineIndicator />
    </div>
  );
}
