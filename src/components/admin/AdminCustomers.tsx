import React, { useMemo, useState } from 'react';
import {
  Copy,
  Download,
  Gift,
  MapPin,
  Phone,
  Search,
  ShoppingBag,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { formatKg } from '../../lib/farmAssets';
import { formatCurrency } from '../../lib/utils';
import {
  AdminLuckySpinRecord,
  AdminOrder,
  ORDER_STATUS_META,
  downloadCsv,
  normalizePhoneKey,
  toDateKey,
  toOrderDate,
} from './adminTypes';

interface CustomerSummary {
  key: string;
  name: string;
  phone: string;
  phoneKey: string;
  address: string;
  email: string;
  isGuest: boolean;
  orders: AdminOrder[];
  spins: AdminLuckySpinRecord[];
  activeOrderCount: number;
  deliveredOrderCount: number;
  pendingOrderCount: number;
  cancelledOrderCount: number;
  totalSpent: number;
  totalWeightKg: number;
  lastOrderDate: Date | null;
}

type CustomerFilter = 'all' | 'repeat' | 'pending' | 'guest' | 'signed_in';
type CustomerSort = 'spent' | 'orders' | 'recent';

interface AdminCustomersProps {
  orders: AdminOrder[];
  luckySpins: AdminLuckySpinRecord[];
  onUpdateOrderStatus: (orderId: string, status: AdminOrder['status']) => Promise<void>;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'K';
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const AdminCustomers: React.FC<AdminCustomersProps> = ({
  orders,
  luckySpins,
  onUpdateOrderStatus,
}) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<CustomerFilter>('all');
  const [sortBy, setSortBy] = useState<CustomerSort>('spent');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const customers = useMemo<CustomerSummary[]>(() => {
    const map = new Map<string, CustomerSummary>();

    for (const order of orders) {
      const phoneKey = normalizePhoneKey(order.customerPhone);
      // Merge repeat guest buyers who share the same phone number
      const key = phoneKey.length >= 8 ? `phone_${phoneKey}` : `uid_${order.userId || order.id}`;
      const orderDate = toOrderDate(order.createdAt);

      let entry = map.get(key);
      if (!entry) {
        entry = {
          key,
          name: (order.customerName || order.userName || 'Khách hàng').trim(),
          phone: order.customerPhone || '',
          phoneKey,
          address: order.customerAddress || '',
          email: order.userEmail || '',
          isGuest: Boolean(order.isGuest),
          orders: [],
          spins: [],
          activeOrderCount: 0,
          deliveredOrderCount: 0,
          pendingOrderCount: 0,
          cancelledOrderCount: 0,
          totalSpent: 0,
          totalWeightKg: 0,
          lastOrderDate: orderDate,
        };
        map.set(key, entry);
      } else {
        if (!entry.phone && order.customerPhone) entry.phone = order.customerPhone;
        if (!entry.address && order.customerAddress) entry.address = order.customerAddress;
        if (!entry.email && order.userEmail) entry.email = order.userEmail;
        if (!order.isGuest) entry.isGuest = false;
        if (orderDate && (!entry.lastOrderDate || orderDate > entry.lastOrderDate)) {
          entry.lastOrderDate = orderDate;
          if (order.customerName) entry.name = order.customerName.trim();
          if (order.customerAddress) entry.address = order.customerAddress;
        }
      }

      entry.orders.push(order);
      if (order.status === 'cancelled') {
        entry.cancelledOrderCount += 1;
      } else {
        entry.activeOrderCount += 1;
        entry.totalSpent += order.totalAmount || 0;
        entry.totalWeightKg += order.totalWeightKg || 0;
        if (order.status === 'delivered') entry.deliveredOrderCount += 1;
        if (order.status === 'pending') entry.pendingOrderCount += 1;
      }
    }

    // Attach matching Lucky Wheel spins
    for (const spin of luckySpins) {
      const spinPhoneKey = normalizePhoneKey(spin.customerPhone);
      const matchKey = spinPhoneKey.length >= 8 ? `phone_${spinPhoneKey}` : `uid_${spin.userId}`;
      const matched = map.get(matchKey);
      if (matched) {
        matched.spins.push(spin);
      } else {
        // Fallback match by orderId
        for (const c of map.values()) {
          if (c.orders.some((o) => o.id === spin.orderId)) {
            c.spins.push(spin);
            break;
          }
        }
      }
    }

    return Array.from(map.values()).map((c) => ({
      ...c,
      orders: [...c.orders].sort((a, b) => {
        const ta = toOrderDate(a.createdAt)?.getTime() || 0;
        const tb = toOrderDate(b.createdAt)?.getTime() || 0;
        return tb - ta;
      }),
    }));
  }, [orders, luckySpins]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = customers.filter((c) => {
      if (filter === 'repeat' && c.activeOrderCount < 2) return false;
      if (filter === 'pending' && c.pendingOrderCount === 0) return false;
      if (filter === 'guest' && !c.isGuest) return false;
      if (filter === 'signed_in' && c.isGuest) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
      );
    });

    return list.sort((a, b) => {
      if (sortBy === 'orders') return b.activeOrderCount - a.activeOrderCount || b.totalSpent - a.totalSpent;
      if (sortBy === 'recent') {
        const ta = a.lastOrderDate?.getTime() || 0;
        const tb = b.lastOrderDate?.getTime() || 0;
        return tb - ta;
      }
      return b.totalSpent - a.totalSpent || b.activeOrderCount - a.activeOrderCount;
    });
  }, [customers, search, filter, sortBy]);

  const selectedCustomer = useMemo(
    () => (selectedKey ? customers.find((c) => c.key === selectedKey) || null : null),
    [customers, selectedKey]
  );

  const summaryStats = useMemo(() => {
    const repeatCount = customers.filter((c) => c.activeOrderCount >= 2).length;
    const guestCount = customers.filter((c) => c.isGuest).length;
    const topCustomer = [...customers].sort((a, b) => b.totalSpent - a.totalSpent)[0] || null;
    return {
      total: customers.length,
      repeatCount,
      guestCount,
      topCustomer,
    };
  }, [customers]);

  const copyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`Đã sao chép ${label}`);
    } catch {
      toast.error('Không thể sao chép');
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Tên khách hàng',
      'Số điện thoại',
      'Địa chỉ gần nhất',
      'Phân loại',
      'Số đơn hợp lệ',
      'Đã giao',
      'Đang chờ',
      'Đã hủy',
      'Khối lượng đã mua (kg)',
      'Tổng chi tiêu (VNĐ)',
      'Voucher đang có',
      'Lần đặt gần nhất',
    ];
    const rows = filteredCustomers.map((c) => [
      c.name,
      c.phone,
      c.address,
      c.isGuest ? 'Khách đặt nhanh' : 'Tài khoản Google',
      c.activeOrderCount,
      c.deliveredOrderCount,
      c.pendingOrderCount,
      c.cancelledOrderCount,
      Number(c.totalWeightKg.toFixed(2)),
      c.totalSpent,
      c.spins.filter((s) => !s.used && s.prizeKey !== 'luck').length,
      c.lastOrderDate ? c.lastOrderDate.toLocaleDateString('vi-VN') : '',
    ]);
    downloadCsv(`khach-hang-trai-nam-${toDateKey(new Date())}.csv`, headers, rows);
  };

  return (
    <section className="space-y-4">
      {/* Customer KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-stone-200 space-y-1.5">
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-xs font-bold uppercase tracking-wider">Tổng khách hàng</span>
            <Users className="w-4 h-4 text-emerald-800" />
          </div>
          <p className="font-mono tabular-nums text-2xl font-bold text-stone-900">
            {summaryStats.total}
          </p>
          <p className="text-xs text-stone-500">Tự động gộp theo SĐT</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-stone-200 space-y-1.5">
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-xs font-bold uppercase tracking-wider">Khách quay lại</span>
            <UserCheck className="w-4 h-4 text-emerald-800" />
          </div>
          <p className="font-mono tabular-nums text-2xl font-bold text-emerald-800">
            {summaryStats.repeatCount}
          </p>
          <p className="text-xs text-stone-500">Đã đặt từ 2 đơn trở lên</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-stone-200 space-y-1.5">
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-xs font-bold uppercase tracking-wider">Khách đặt nhanh</span>
            <ShoppingBag className="w-4 h-4 text-stone-600" />
          </div>
          <p className="font-mono tabular-nums text-2xl font-bold text-stone-900">
            {summaryStats.guestCount}
          </p>
          <p className="text-xs text-stone-500">Không cần đăng nhập Google</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-stone-200 space-y-1.5">
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-xs font-bold uppercase tracking-wider">Khách mua nhiều nhất</span>
            <Wallet className="w-4 h-4 text-amber-700" />
          </div>
          <p className="text-base font-bold text-stone-900 truncate">
            {summaryStats.topCustomer ? summaryStats.topCustomer.name : '—'}
          </p>
          <p className="text-xs font-mono tabular-nums text-emerald-800 font-semibold">
            {summaryStats.topCustomer
              ? formatCurrency(summaryStats.topCustomer.totalSpent)
              : 'Chưa có dữ liệu'}
          </p>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-stone-200 rounded-2xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 min-w-0">
          <div className="relative w-full sm:w-72 shrink-0">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên, SĐT, địa chỉ..."
              className="w-full h-10 bg-stone-50 border border-stone-200 rounded-xl pl-10 pr-8 text-sm outline-none focus:border-emerald-800"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                aria-label="Xóa tìm kiếm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-xl overflow-x-auto">
            {[
              { id: 'all', label: `Tất cả (${customers.length})` },
              { id: 'repeat', label: `Khách quen (${summaryStats.repeatCount})` },
              { id: 'pending', label: `Có đơn chờ (${customers.filter((c) => c.pendingOrderCount > 0).length})` },
              { id: 'guest', label: `Đặt nhanh (${summaryStats.guestCount})` },
              { id: 'signed_in', label: `Tài khoản (${customers.length - summaryStats.guestCount})` },
            ].map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFilter(chip.id as CustomerFilter)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  filter === chip.id ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as CustomerSort)}
            aria-label="Sắp xếp khách hàng"
            className="h-10 bg-stone-50 border border-stone-200 rounded-xl px-3 text-xs font-bold text-stone-700 outline-none focus:border-emerald-800"
          >
            <option value="spent">Chi tiêu cao nhất</option>
            <option value="orders">Nhiều đơn nhất</option>
            <option value="recent">Mới đặt gần nhất</option>
          </select>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredCustomers.length === 0}
            className="h-10 px-4 rounded-xl border border-stone-200 bg-white hover:border-emerald-800 hover:text-emerald-800 text-xs font-bold text-stone-700 inline-flex items-center gap-1.5 transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Xuất CSV</span>
          </button>
        </div>
      </div>

      {/* Customer Directory Table */}
      {filteredCustomers.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center text-sm text-stone-500">
          {customers.length === 0
            ? 'Chưa có khách hàng nào đặt nấm.'
            : 'Không tìm thấy khách hàng phù hợp với bộ lọc.'}
        </div>
      ) : (
        <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-stone-50 border-b border-stone-200">
                <tr>
                  <th className="px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-stone-500">
                    Khách hàng
                  </th>
                  <th className="px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-stone-500">
                    Liên hệ & Địa chỉ
                  </th>
                  <th className="px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-stone-500">
                    Số đơn / Khối lượng
                  </th>
                  <th className="px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-stone-500 text-right">
                    Tổng chi tiêu
                  </th>
                  <th className="px-4 py-3.5 text-xs font-bold uppercase tracking-wider text-stone-500">
                    Lần đặt cuối
                  </th>
                  <th className="px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-stone-500 text-right">
                    Hồ sơ
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-sm">
                {filteredCustomers.map((c) => {
                  const availableVouchers = c.spins.filter((s) => !s.used && s.prizeKey !== 'luck').length;
                  return (
                    <tr key={c.key} className="hover:bg-stone-50/60 transition-colors">
                      <td className="px-5 py-3.5 min-w-[200px]">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-emerald-800/10 text-emerald-900 font-bold text-xs flex items-center justify-center shrink-0">
                            {getInitials(c.name)}
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-stone-900 truncate">{c.name}</p>
                            <p className="text-xs text-stone-500 truncate">
                              {c.isGuest ? 'Đặt nhanh' : 'Tài khoản Google'}
                              {c.activeOrderCount >= 2 ? ' · Khách quen' : ''}
                              {c.pendingOrderCount > 0 ? ` · ${c.pendingOrderCount} đơn chờ` : ''}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 min-w-[220px]">
                        <div className="space-y-0.5">
                          {c.phone ? (
                            <a
                              href={`tel:${c.phone}`}
                              className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-emerald-800 hover:underline tabular-nums"
                            >
                              <Phone className="w-3.5 h-3.5" />
                              {c.phone}
                            </a>
                          ) : (
                            <span className="text-xs text-stone-400">Chưa có SĐT</span>
                          )}
                          <p className="text-xs text-stone-500 truncate max-w-[240px]">
                            {c.address || c.email || 'Chưa có địa chỉ'}
                          </p>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <p className="font-mono font-bold text-stone-900 tabular-nums">
                          {c.activeOrderCount} đơn · {formatKg(c.totalWeightKg)} kg
                        </p>
                        {availableVouchers > 0 && (
                          <p className="text-[11px] font-semibold text-amber-700 inline-flex items-center gap-1 mt-0.5">
                            <Gift className="w-3 h-3" />
                            {availableVouchers} voucher chưa dùng
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3.5 font-mono tabular-nums font-bold text-emerald-900 text-right whitespace-nowrap">
                        {formatCurrency(c.totalSpent)}
                      </td>

                      <td className="px-4 py-3.5 text-xs text-stone-600 whitespace-nowrap font-mono tabular-nums">
                        {c.lastOrderDate ? c.lastOrderDate.toLocaleDateString('vi-VN') : '—'}
                      </td>

                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedKey(c.key)}
                          className="h-9 px-3.5 rounded-xl bg-stone-100 hover:bg-emerald-800 text-stone-800 hover:text-white text-xs font-bold transition-colors cursor-pointer"
                        >
                          Xem lịch sử
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Customer Detail Drawer / Modal */}
      {selectedCustomer && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={`Hồ sơ khách hàng ${selectedCustomer.name}`}
        >
          <div
            onClick={() => setSelectedKey(null)}
            className="absolute inset-0 bg-stone-950/50 backdrop-blur-xs"
          />
          <aside className="relative z-10 w-full max-w-lg h-full bg-white shadow-2xl border-l border-stone-200 flex flex-col">
            <div className="px-6 py-5 bg-emerald-900 text-white flex items-start justify-between gap-3 shrink-0">
              <div className="space-y-1 min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-200">
                  {selectedCustomer.isGuest ? 'Khách đặt nhanh' : 'Khách có tài khoản'}
                  {selectedCustomer.activeOrderCount >= 2 ? ' · Khách quen' : ''}
                </p>
                <h3 className="font-display text-xl font-bold truncate">
                  {selectedCustomer.name}
                </h3>
                <p className="text-xs text-emerald-100 font-mono tabular-nums">
                  {selectedCustomer.activeOrderCount} đơn hợp lệ · {formatCurrency(selectedCustomer.totalSpent)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedKey(null)}
                className="p-2 hover:bg-white/10 rounded-full transition-colors cursor-pointer shrink-0"
                aria-label="Đóng hồ sơ"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6 overflow-y-auto flex-1">
              {/* Contact Actions */}
              <div className="bg-[#FAF9F6] border border-stone-200 rounded-2xl p-4 space-y-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-stone-800 font-mono font-bold tabular-nums min-w-0">
                    <Phone className="w-4 h-4 text-emerald-800 shrink-0" />
                    <span className="truncate">{selectedCustomer.phone || 'Chưa có SĐT'}</span>
                  </div>
                  {selectedCustomer.phone && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => copyText(selectedCustomer.phone, 'số điện thoại')}
                        className="h-8 px-2.5 rounded-lg border border-stone-200 bg-white text-xs font-semibold text-stone-600 hover:text-stone-900 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        Chép
                      </button>
                      <a
                        href={`tel:${selectedCustomer.phone}`}
                        className="h-8 px-3 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold inline-flex items-center gap-1"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        Gọi
                      </a>
                    </div>
                  )}
                </div>

                <div className="flex items-start justify-between gap-2 pt-2 border-t border-stone-200/70">
                  <div className="flex items-start gap-2 text-stone-700 min-w-0">
                    <MapPin className="w-4 h-4 text-stone-400 shrink-0 mt-0.5" />
                    <span className="text-xs leading-relaxed">
                      {selectedCustomer.address || 'Chưa cung cấp địa chỉ giao hàng'}
                    </span>
                  </div>
                  {selectedCustomer.address && (
                    <button
                      type="button"
                      onClick={() => copyText(selectedCustomer.address, 'địa chỉ')}
                      className="h-8 px-2.5 rounded-lg border border-stone-200 bg-white text-xs font-semibold text-stone-600 hover:text-stone-900 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Mini Summary */}
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="p-3 bg-stone-50 rounded-xl border border-stone-200">
                  <p className="text-[11px] font-semibold text-stone-500">Đã giao</p>
                  <p className="font-mono text-lg font-bold text-emerald-800 tabular-nums">
                    {selectedCustomer.deliveredOrderCount}
                  </p>
                </div>
                <div className="p-3 bg-stone-50 rounded-xl border border-stone-200">
                  <p className="text-[11px] font-semibold text-stone-500">Tổng cân</p>
                  <p className="font-mono text-lg font-bold text-stone-900 tabular-nums">
                    {formatKg(selectedCustomer.totalWeightKg)} kg
                  </p>
                </div>
                <div className="p-3 bg-stone-50 rounded-xl border border-stone-200">
                  <p className="text-[11px] font-semibold text-stone-500">Đã hủy</p>
                  <p className="font-mono text-lg font-bold text-red-700 tabular-nums">
                    {selectedCustomer.cancelledOrderCount}
                  </p>
                </div>
              </div>

              {/* Customer Lucky Wheel Vouchers */}
              {selectedCustomer.spins.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                    <Gift className="w-3.5 h-3.5 text-amber-700" />
                    Lịch sử vòng quay ({selectedCustomer.spins.length})
                  </h4>
                  <div className="space-y-2">
                    {selectedCustomer.spins.map((spin) => (
                      <div
                        key={spin.id}
                        className="p-3 rounded-xl border border-stone-200 bg-white flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-stone-900 truncate">{spin.prizeLabel}</p>
                          <p className="font-mono text-emerald-800 mt-0.5">
                            {spin.voucherCode || 'Không phát sinh mã'}
                          </p>
                        </div>
                        <span
                          className={`font-semibold shrink-0 ${
                            spin.prizeKey === 'luck'
                              ? 'text-stone-400'
                              : spin.used
                              ? 'text-stone-500'
                              : 'text-emerald-800'
                          }`}
                        >
                          {spin.prizeKey === 'luck'
                            ? '—'
                            : spin.used
                            ? 'Đã dùng'
                            : 'Chưa dùng'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Order History */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-stone-500">
                  Lịch sử đặt nấm ({selectedCustomer.orders.length} đơn)
                </h4>
                <div className="space-y-2.5">
                  {selectedCustomer.orders.map((order) => {
                    const dt = toOrderDate(order.createdAt);
                    return (
                      <div
                        key={order.id}
                        className="p-3.5 rounded-xl border border-stone-200 bg-white space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-mono font-bold text-stone-900">
                              #{order.id.slice(-6).toUpperCase()}
                              <span className="font-sans font-normal text-stone-500 ml-1.5">
                                {dt ? dt.toLocaleString('vi-VN') : ''}
                              </span>
                            </p>
                            <p className="text-xs font-semibold text-stone-800 mt-1">
                              {order.itemsSummary || 'Đơn đặt nấm'}
                            </p>
                          </div>
                          <p className="font-mono tabular-nums font-bold text-sm text-emerald-900 shrink-0">
                            {formatCurrency(order.totalAmount)}
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-100">
                          <span className="text-[11px] text-stone-500 font-mono">
                            {order.totalWeightKg ? `${formatKg(order.totalWeightKg)} kg` : ''}
                            {order.deliverySlot ? ` · ${order.deliverySlot}` : ''}
                          </span>
                          <select
                            value={order.status}
                            onChange={(e) =>
                              onUpdateOrderStatus(order.id, e.target.value as AdminOrder['status'])
                            }
                            aria-label={`Đổi trạng thái đơn #${order.id.slice(-6)}`}
                            className="h-8 px-2.5 rounded-lg border border-stone-200 bg-stone-50 text-[11px] font-bold text-stone-800 outline-none focus:border-emerald-800"
                          >
                            {(Object.keys(ORDER_STATUS_META) as AdminOrder['status'][]).map((s) => (
                              <option key={s} value={s}>
                                {ORDER_STATUS_META[s].label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}
    </section>
  );
};
