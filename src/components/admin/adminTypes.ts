export interface AdminOrderItemRecord {
  id: string;
  productId: string;
  productName: string;
  price: number;
  unit?: string;
  quantity: number;
  imageUrl?: string;
}

export interface AdminOrder {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  customerName?: string;
  customerPhone?: string;
  customerAddress?: string;
  deliverySlot?: string;
  note?: string;
  itemsSummary?: string;
  totalWeightKg?: number;
  totalAmount: number;
  voucherCode?: string;
  discountAmount?: number;
  bonusGift?: string;
  status: 'pending' | 'processing' | 'shipped' | 'delivered' | 'cancelled';
  isGuest?: boolean;
  createdAt: any;
}

export interface AdminLuckySpinRecord {
  id: string;
  orderId: string;
  userId: string;
  customerName: string;
  customerPhone: string;
  prizeKey: 'luck' | 'voucher_5k' | 'voucher_10k' | 'free_1kg';
  prizeLabel: string;
  discountAmount: number;
  freeKg: number;
  voucherCode: string;
  used: boolean;
  usedOrderId: string;
  createdAt: any;
}

export const ORDER_STATUS_META: Record<
  AdminOrder['status'],
  { label: string; badgeClass: string }
> = {
  pending: {
    label: 'Chờ xác nhận',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  processing: {
    label: 'Đang hái & đóng gói',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  shipped: {
    label: 'Đang giao',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  delivered: {
    label: 'Đã giao xong',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  cancelled: {
    label: 'Đã hủy',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
  },
};

export function toOrderDate(ts: any): Date | null {
  if (!ts) return null;
  if (typeof ts.toDate === 'function') return ts.toDate();
  if (ts instanceof Date) return ts;
  if (typeof ts.seconds === 'number') return new Date(ts.seconds * 1000);
  const parsed = new Date(ts);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** Local YYYY-MM-DD key using the browser timezone (Vietnam time on user device). */
export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatShortDateVi(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}/${parts[1]}`;
}

export function formatFullDateVi(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function normalizePhoneKey(phone?: string): string {
  if (!phone) return '';
  return phone.replace(/[^\d]/g, '');
}

/** Export rows to UTF-8 BOM CSV so Microsoft Excel opens Vietnamese accents cleanly. */
export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes('"') || str.includes(',') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
