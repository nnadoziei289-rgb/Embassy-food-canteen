import type { FulfillmentType, KitchenOrderStatus } from '../types/canteen';

export type NotificationPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

let swRegistrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;

export function getBrowserNotificationState(): NotificationPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function registerOrderServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  if (!swRegistrationPromise) {
    swRegistrationPromise = navigator.serviceWorker
      .getRegistration('/')
      .then((existing) => existing || navigator.serviceWorker.register('/sw.js', { scope: '/' }))
      .catch(() => null);
  }
  return swRegistrationPromise;
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermissionState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted' || Notification.permission === 'denied') {
    return Notification.permission;
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return getBrowserNotificationState();
  }
}

export function playOrderUpdateChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [587.33, 880]; // D5 -> A5 warm two-tone chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      gain.gain.setValueAtTime(0.001, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.11 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.3);
    });
  } catch {
    // Ignore audio context autoplay restrictions
  }
}

export function getKitchenStatusNotificationCopy(
  orderCode: string,
  status: KitchenOrderStatus,
  fulfillmentType: FulfillmentType
): { title: string; body: string } {
  switch (status) {
    case 'confirmed':
      return {
        title: `Order Confirmed · ${orderCode}`,
        body: 'Jaleyemi Kitchen desk has received your order.',
      };
    case 'preparing':
      return {
        title: `Kitchen Preparing · ${orderCode}`,
        body: 'Our cooks are dishing your fresh swallows, soups, and proteins.',
      };
    case 'ready':
      return {
        title:
          fulfillmentType === 'dine-in'
            ? `Plated for Table · ${orderCode}`
            : `Packed & Ready · ${orderCode}`,
        body:
          fulfillmentType === 'delivery'
            ? 'Sealed hot and awaiting our Osogbo dispatch rider.'
            : fulfillmentType === 'pickup'
              ? 'Ready for collection at the Jaleyemi takeaway counter.'
              : 'Your dishes are ready to be served at your dining table.',
      };
    case 'dispatched':
      return {
        title:
          fulfillmentType === 'delivery'
            ? `Rider En Route · ${orderCode}`
            : fulfillmentType === 'pickup'
              ? `At Pickup Counter · ${orderCode}`
              : `Served at Table · ${orderCode}`,
        body:
          fulfillmentType === 'delivery'
            ? 'Your rider has left Jaleyemi Junction and is heading to you in Osogbo.'
            : fulfillmentType === 'pickup'
              ? 'Please collect your order at the Jaleyemi reception counter.'
              : 'Served at your table. Enjoy your meal at Embassy Food Canteen.',
      };
    case 'completed':
      return {
        title: `Order Completed · ${orderCode}`,
        body: 'Your order is fulfilled. Thank you for dining with Embassy Food Canteen.',
      };
    default:
      return {
        title: `Order Update · ${orderCode}`,
        body: 'Your order preparation status has updated.',
      };
  }
}

export async function dispatchOrderStatusNotification(
  orderCode: string,
  title: string,
  body: string
): Promise<boolean> {
  playOrderUpdateChime();

  const permission = getBrowserNotificationState();
  if (permission !== 'granted') {
    return false;
  }

  try {
    const reg = await registerOrderServiceWorker();
    if (reg && typeof reg.showNotification === 'function') {
      await reg.showNotification(title, {
        body,
        icon: '/pwa-192x192.png',
        tag: `embassy-order-${orderCode}`,
        data: { orderCode },
      });
      return true;
    }

    const targetWorker = reg?.active || navigator.serviceWorker?.controller;
    if (targetWorker) {
      targetWorker.postMessage({
        type: 'ORDER_STATUS_UPDATE',
        orderCode,
        title,
        body,
      });
      return true;
    }

    new Notification(title, {
      body,
      tag: `embassy-order-${orderCode}`,
    });
    return true;
  } catch {
    return false;
  }
}
