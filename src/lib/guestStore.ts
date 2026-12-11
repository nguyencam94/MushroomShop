import { CartItem } from './firebase';

const GUEST_ID_KEY = 'mushroom_guest_id';
const GUEST_CONTACT_KEY = 'mushroom_guest_contact';
const GUEST_CART_KEY = 'mushroom_guest_cart';
const GUEST_ORDERS_KEY = 'mushroom_guest_orders';

export const GUEST_CART_EVENT = 'guest-cart-updated';

export interface GuestContact {
  customerName: string;
  customerPhone: string;
  customerAddress: string;
}

export interface GuestOrderItemSummary {
  productId: string;
  productName: string;
  price: number;
  unit: string;
  quantity: number;
}

export interface GuestOrderRecord {
  id: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  deliverySlot: string;
  note: string;
  itemsSummary: string;
  totalWeightKg: number;
  totalAmount: number;
  createdAtIso: string;
  items: GuestOrderItemSummary[];
}

export function getOrCreateGuestId(): string {
  try {
    const existing = localStorage.getItem(GUEST_ID_KEY);
    if (existing && /^guest_[a-zA-Z0-9_-]{8,}$/.test(existing)) {
      return existing;
    }
    const randomPart = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    const newId = `guest_${randomPart}`;
    localStorage.setItem(GUEST_ID_KEY, newId);
    return newId;
  } catch {
    return `guest_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }
}

export function getGuestContact(): GuestContact {
  try {
    const raw = localStorage.getItem(GUEST_CONTACT_KEY);
    if (!raw) return { customerName: '', customerPhone: '', customerAddress: '' };
    const parsed = JSON.parse(raw);
    return {
      customerName: typeof parsed.customerName === 'string' ? parsed.customerName : '',
      customerPhone: typeof parsed.customerPhone === 'string' ? parsed.customerPhone : '',
      customerAddress: typeof parsed.customerAddress === 'string' ? parsed.customerAddress : '',
    };
  } catch {
    return { customerName: '', customerPhone: '', customerAddress: '' };
  }
}

export function saveGuestContact(contact: GuestContact): void {
  try {
    localStorage.setItem(GUEST_CONTACT_KEY, JSON.stringify(contact));
  } catch {
    // ignore storage errors
  }
}

export function getGuestCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(GUEST_CART_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeGuestCart(items: CartItem[]): void {
  try {
    localStorage.setItem(GUEST_CART_KEY, JSON.stringify(items));
    window.dispatchEvent(new Event(GUEST_CART_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function addToGuestCart(item: Omit<CartItem, 'id'>): void {
  const current = getGuestCart();
  const idx = current.findIndex((c) => c.productId === item.productId);
  if (idx >= 0) {
    current[idx] = {
      ...current[idx],
      quantity: Math.round((current[idx].quantity + item.quantity) * 10) / 10,
      price: item.price,
      imageUrl: item.imageUrl,
      productName: item.productName,
    };
  } else {
    current.push({
      ...item,
      id: item.productId,
    });
  }
  writeGuestCart(current);
}

export function updateGuestCartQty(itemId: string, delta: number): void {
  const current = getGuestCart();
  const next = current
    .map((item) => {
      if (item.id !== itemId && item.productId !== itemId) return item;
      const newQty = Math.round((item.quantity + delta) * 10) / 10;
      return { ...item, quantity: newQty };
    })
    .filter((item) => item.quantity > 0);
  writeGuestCart(next);
}

export function removeFromGuestCart(itemId: string): void {
  const current = getGuestCart();
  writeGuestCart(current.filter((item) => item.id !== itemId && item.productId !== itemId));
}

export function clearGuestCart(): void {
  writeGuestCart([]);
}

export function getGuestOrders(): GuestOrderRecord[] {
  try {
    const raw = localStorage.getItem(GUEST_ORDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveGuestOrder(order: GuestOrderRecord): void {
  try {
    const existing = getGuestOrders().filter((o) => o.id !== order.id);
    const updated = [order, ...existing].slice(0, 20);
    localStorage.setItem(GUEST_ORDERS_KEY, JSON.stringify(updated));
  } catch {
    // ignore storage errors
  }
}

const LUCKY_SPINS_KEY = 'mushroom_lucky_spins';
export const LUCKY_SPINS_EVENT = 'lucky-spins-updated';

export interface LocalLuckySpinRecord {
  orderId: string;
  userId: string;
  prizeKey: 'luck' | 'voucher_5k' | 'voucher_10k' | 'free_1kg';
  prizeLabel: string;
  discountAmount: number;
  freeKg: number;
  voucherCode: string;
  used: boolean;
  usedOrderId: string;
  createdAtIso: string;
}

export function getLocalLuckySpins(): LocalLuckySpinRecord[] {
  try {
    const raw = localStorage.getItem(LUCKY_SPINS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function hasLocalOrderSpun(orderId: string): boolean {
  return getLocalLuckySpins().some((s) => s.orderId === orderId);
}

export function getLocalSpinForOrder(orderId: string): LocalLuckySpinRecord | undefined {
  return getLocalLuckySpins().find((s) => s.orderId === orderId);
}

export function saveLocalLuckySpin(record: LocalLuckySpinRecord): void {
  try {
    const existing = getLocalLuckySpins().filter((s) => s.orderId !== record.orderId);
    const updated = [record, ...existing].slice(0, 50);
    localStorage.setItem(LUCKY_SPINS_KEY, JSON.stringify(updated));
    window.dispatchEvent(new Event(LUCKY_SPINS_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function getLocalAvailableVouchers(): LocalLuckySpinRecord[] {
  return getLocalLuckySpins().filter(
    (s) => !s.used && Boolean(s.voucherCode) && s.prizeKey !== 'luck'
  );
}

export function markLocalVoucherUsed(orderId: string, usedOrderId: string): void {
  try {
    const updated = getLocalLuckySpins().map((s) =>
      s.orderId === orderId ? { ...s, used: true, usedOrderId } : s
    );
    localStorage.setItem(LUCKY_SPINS_KEY, JSON.stringify(updated));
    window.dispatchEvent(new Event(LUCKY_SPINS_EVENT));
  } catch {
    // ignore storage errors
  }
}
