import React, { useEffect, useState } from 'react';
import { collection, query, where, onSnapshot, getDocs } from 'firebase/firestore';
import { db, loginWithGoogle, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../components/AuthProvider';
import { formatCurrency } from '../lib/utils';
import { formatKg } from '../lib/farmAssets';
import {
  GuestOrderRecord,
  LUCKY_SPINS_EVENT,
  LocalLuckySpinRecord,
  getGuestOrders,
  getLocalLuckySpins,
} from '../lib/guestStore';
import {
  Loader2,
  Clock,
  Package,
  Truck,
  CheckCircle,
  XCircle,
  ChevronDown,
  MapPin,
  Phone,
  ArrowLeft,
  LogIn,
  Gift,
  TicketPercent,
} from 'lucide-react';
import { Link } from 'react-router-dom';

interface OrderItemRecord {
  id: string;
  productId: string;
  productName: string;
  price: number;
  unit?: string;
  quantity: number;
  imageUrl?: string;
}

interface CustomerOrder {
  id: string;
  userId: string;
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
  createdAt: any;
}

const statusConfig = {
  pending: {
    label: 'Chờ trại xác nhận',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    icon: Clock,
  },
  processing: {
    label: 'Đang hái & đóng gói',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    icon: Package,
  },
  shipped: {
    label: 'Đang giao hàng',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    icon: Truck,
  },
  delivered: {
    label: 'Đã nhận nấm',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    icon: CheckCircle,
  },
  cancelled: {
    label: 'Đã hủy',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
    icon: XCircle,
  },
};

export const ProfileOrders: React.FC = () => {
  const { user, loading: authLoading } = useAuth();
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [guestOrders, setGuestOrders] = useState<GuestOrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [itemsMap, setItemsMap] = useState<Record<string, OrderItemRecord[]>>({});
  const [loadingItemsId, setLoadingItemsId] = useState<string | null>(null);
  const [spinsByOrderId, setSpinsByOrderId] = useState<Record<string, LocalLuckySpinRecord>>({});

  useEffect(() => {
    const syncLocalSpins = () => {
      const localList = getLocalLuckySpins();
      setSpinsByOrderId((prev) => {
        const next = { ...prev };
        localList.forEach((s) => {
          next[s.orderId] = s;
        });
        return next;
      });
    };

    syncLocalSpins();
    window.addEventListener(LUCKY_SPINS_EVENT, syncLocalSpins);
    return () => window.removeEventListener(LUCKY_SPINS_EVENT, syncLocalSpins);
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setGuestOrders(getGuestOrders());
      setLoading(false);
      return;
    }

    const qSpins = query(collection(db, 'luckySpins'), where('userId', '==', user.uid));
    const unsubSpins = onSnapshot(
      qSpins,
      (snap) => {
        const remoteMap: Record<string, LocalLuckySpinRecord> = {};
        snap.forEach((d) => {
          const data = d.data();
          remoteMap[data.orderId || d.id] = {
            orderId: data.orderId || d.id,
            userId: data.userId,
            prizeKey: data.prizeKey,
            prizeLabel: data.prizeLabel,
            discountAmount: Number(data.discountAmount) || 0,
            freeKg: Number(data.freeKg) || 0,
            voucherCode: data.voucherCode || '',
            used: Boolean(data.used),
            usedOrderId: data.usedOrderId || '',
            createdAtIso: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : '',
          };
        });
        setSpinsByOrderId((prev) => ({ ...prev, ...remoteMap }));
      },
      (err) => console.warn('Lucky spins listener error:', err)
    );

    // Query without orderBy to avoid requiring a composite index; sort client-side.
    const q = query(collection(db, 'orders'), where('userId', '==', user.uid));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: CustomerOrder[] = [];
        snapshot.forEach((docSnap) => {
          list.push({ id: docSnap.id, ...docSnap.data() } as CustomerOrder);
        });
        list.sort((a, b) => {
          const tA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
          const tB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
          return tB - tA;
        });
        setOrders(list);
        setLoading(false);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'orders');
        setLoading(false);
      }
    );

    return () => {
      unsubSpins();
      unsubscribe();
    };
  }, [user, authLoading]);

  const handleToggleExpand = async (orderId: string, isGuest = false) => {
    if (expandedId === orderId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(orderId);
    if (!isGuest && !itemsMap[orderId]) {
      setLoadingItemsId(orderId);
      try {
        const snap = await getDocs(collection(db, 'orders', orderId, 'items'));
        const list: OrderItemRecord[] = [];
        snap.forEach((d) => {
          list.push({ id: d.id, ...d.data() } as OrderItemRecord);
        });
        setItemsMap((prev) => ({ ...prev, [orderId]: list }));
      } catch (err) {
        console.error('Failed to fetch order items:', err);
      } finally {
        setLoadingItemsId(null);
      }
    }
  };

  if (authLoading || loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-700" />
      </div>
    );
  }

  const wonVouchers = (Object.values(spinsByOrderId) as LocalLuckySpinRecord[]).filter(
    (s) => s.prizeKey !== 'luck' && Boolean(s.voucherCode)
  );

  const renderVoucherSection = () => {
    if (wonVouchers.length === 0) return null;
    return (
      <section className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm sm:text-base font-bold text-stone-900 font-display flex items-center gap-2">
            <TicketPercent className="w-4 h-4 text-emerald-800" />
            <span>Quà & Voucher vòng quay của bạn</span>
          </h2>
          <span className="text-xs font-mono font-semibold text-stone-500 tabular-nums">
            {wonVouchers.filter((v) => !v.used).length} khả dụng
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {wonVouchers.map((v) => (
            <div
              key={v.orderId}
              className={`rounded-xl border p-3 flex items-center justify-between gap-3 ${
                v.used ? 'bg-stone-50 border-stone-200 opacity-70' : 'bg-emerald-50/60 border-emerald-200'
              }`}
            >
              <div className="min-w-0">
                <p className="text-xs font-bold text-stone-900 truncate">{v.prizeLabel}</p>
                <p className="text-xs font-mono font-semibold text-emerald-800">{v.voucherCode}</p>
              </div>
              <span className={`text-[11px] font-semibold shrink-0 ${v.used ? 'text-stone-500' : 'text-emerald-800'}`}>
                {v.used ? 'Đã dùng' : 'Chưa dùng'}
              </span>
            </div>
          ))}
        </div>
      </section>
    );
  };

  if (!user) {
    return (
      <div className="max-w-4xl mx-auto py-8 sm:py-10 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-200 pb-5">
          <div className="space-y-1">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-500 hover:text-stone-900"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Trang chủ
            </Link>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-stone-900">
              Đơn đặt nấm gần đây trên thiết bị này
            </h1>
            <p className="text-sm text-stone-500">
              Hiển thị các đơn bạn đã đặt nhanh dưới dạng khách mà không cần đăng nhập Google.
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={() => loginWithGoogle()}
              className="h-10 px-4 rounded-xl border border-stone-200 bg-white text-stone-800 text-xs font-bold inline-flex items-center gap-1.5 hover:border-stone-400 transition-colors"
            >
              <LogIn className="w-3.5 h-3.5" />
              Đăng nhập Google
            </button>
            <Link
              to="/"
              className="h-10 px-4 rounded-xl bg-emerald-800 text-white text-xs font-bold flex items-center hover:bg-emerald-900 transition-colors"
            >
              Đặt thêm nấm
            </Link>
          </div>
        </div>

        {renderVoucherSection()}

        {guestOrders.length === 0 ? (
          <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center space-y-4">
            <p className="font-bold text-stone-700">Chưa có đơn đặt nấm nào trên trình duyệt này.</p>
            <Link
              to="/"
              className="inline-flex h-11 px-6 rounded-xl bg-emerald-800 text-white text-sm font-bold items-center hover:bg-emerald-900 transition-colors"
            >
              Đặt mua nấm hôm nay
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {guestOrders.map((order) => {
              const isExpanded = expandedId === order.id;
              const spinInfo = spinsByOrderId[order.id];
              return (
                <div
                  key={order.id}
                  className="bg-white border border-stone-200 rounded-2xl overflow-hidden"
                >
                  <div
                    onClick={() => handleToggleExpand(order.id, true)}
                    className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer hover:bg-stone-50/50 transition-colors"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-mono tabular-nums font-bold text-sm text-stone-900">
                          #{order.id.slice(-6).toUpperCase()}
                        </span>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-xs font-bold border bg-emerald-50 text-emerald-800 border-emerald-200">
                          <CheckCircle className="w-3.5 h-3.5" />
                          Đã gửi tới trại nấm
                        </span>
                        {order.deliverySlot && (
                          <span className="text-xs font-medium text-stone-500">
                            · {order.deliverySlot}
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-bold text-stone-800 truncate">{order.itemsSummary}</p>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-stone-500">
                        <span>Đặt lúc: {new Date(order.createdAtIso).toLocaleString('vi-VN')}</span>
                        {spinInfo ? (
                          <span className="font-semibold text-emerald-800">
                            · Vòng quay: {spinInfo.prizeLabel}
                          </span>
                        ) : (
                          <Link
                            to={`/vong-quay?orderId=${encodeURIComponent(order.id)}`}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-amber-800 font-bold hover:underline"
                          >
                            <Gift className="w-3.5 h-3.5" />
                            <span>Quay vòng quay may mắn</span>
                          </Link>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                      <div className="text-left sm:text-right">
                        {order.totalWeightKg ? (
                          <p className="text-xs font-mono tabular-nums text-stone-500">
                            {formatKg(order.totalWeightKg)} kg
                          </p>
                        ) : null}
                        <p className="font-mono tabular-nums text-lg font-bold text-stone-900">
                          {formatCurrency(order.totalAmount)}
                        </p>
                      </div>
                      <ChevronDown
                        className={`w-5 h-5 text-stone-400 transition-transform ${
                          isExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="px-5 pb-5 pt-4 border-t border-stone-100 bg-stone-50/50 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                      <div className="bg-white border border-stone-200 rounded-xl p-3.5 space-y-1.5">
                        <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
                          Thông tin nhận nấm
                        </p>
                        <p className="font-semibold text-stone-900">{order.customerName}</p>
                        <p className="text-xs font-mono tabular-nums text-stone-600 flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-stone-400" />
                          {order.customerPhone}
                        </p>
                        <p className="text-xs text-stone-600 flex items-start gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-stone-400 shrink-0 mt-0.5" />
                          <span>{order.customerAddress}</span>
                        </p>
                        {order.note && (
                          <p className="text-xs text-stone-500 pt-1">Ghi chú: {order.note}</p>
                        )}
                      </div>

                      <div className="bg-white border border-stone-200 rounded-xl p-3.5 space-y-2">
                        <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
                          Chi tiết sản lượng
                        </p>
                        <div className="divide-y divide-stone-100">
                          {order.items.map((item, idx) => (
                            <div
                              key={`${item.productId}-${idx}`}
                              className="py-1.5 flex items-center justify-between gap-2 text-xs"
                            >
                              <span className="font-semibold text-stone-800 truncate">
                                {item.productName} ({formatKg(item.quantity)} {item.unit || 'kg'})
                              </span>
                              <span className="font-mono tabular-nums font-bold text-stone-900 shrink-0">
                                {formatCurrency(Math.round(item.price * item.quantity))}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto py-8 sm:py-10 space-y-6">
      <div className="flex items-center justify-between gap-4 border-b border-stone-200 pb-5">
        <div className="space-y-1">
          <Link
            to="/profile"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-500 hover:text-stone-900"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Tài khoản
          </Link>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-stone-900">
            Đơn đặt nấm của tôi
          </h1>
          <p className="text-sm text-stone-500">
            Theo dõi trạng thái thu hoạch và thời gian giao nhận từ Trại Nấm Sò.
          </p>
        </div>
        <Link
          to="/"
          className="h-10 px-4 rounded-xl bg-emerald-800 text-white text-xs font-bold flex items-center hover:bg-emerald-900 transition-colors shrink-0"
        >
          Đặt thêm nấm
        </Link>
      </div>

      {renderVoucherSection()}

      {orders.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center space-y-4">
          <p className="font-bold text-stone-700">Bạn chưa có đơn đặt nấm nào.</p>
          <Link
            to="/"
            className="inline-flex h-11 px-6 rounded-xl bg-emerald-800 text-white text-sm font-bold items-center hover:bg-emerald-900 transition-colors"
          >
            Xem sản lượng nấm hôm nay
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((order) => {
            const status = statusConfig[order.status] || statusConfig.pending;
            const StatusIcon = status.icon;
            const isExpanded = expandedId === order.id;
            const items = itemsMap[order.id] || [];
            const spinInfo = spinsByOrderId[order.id];

            return (
              <div
                key={order.id}
                className="bg-white border border-stone-200 rounded-2xl overflow-hidden"
              >
                <div
                  onClick={() => handleToggleExpand(order.id)}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer hover:bg-stone-50/50 transition-colors"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono tabular-nums font-bold text-sm text-stone-900">
                        #{order.id.slice(-6).toUpperCase()}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-xs font-bold border ${status.badgeClass}`}
                      >
                        <StatusIcon className="w-3.5 h-3.5" />
                        {status.label}
                      </span>
                      {order.deliverySlot && (
                        <span className="text-xs font-medium text-stone-500">
                          · {order.deliverySlot}
                        </span>
                      )}
                      {order.bonusGift && (
                        <span className="text-xs font-semibold text-amber-800">
                          · {order.bonusGift}
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-bold text-stone-800 truncate">
                      {order.itemsSummary || 'Đơn đặt nấm tại trại'}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-stone-500">
                      <span>
                        Đặt lúc:{' '}
                        {order.createdAt?.toDate
                          ? order.createdAt.toDate().toLocaleString('vi-VN')
                          : 'Vừa xong'}
                      </span>
                      {order.status !== 'cancelled' && (
                        spinInfo ? (
                          <span className="font-semibold text-emerald-800">
                            · Vòng quay: {spinInfo.prizeLabel}
                          </span>
                        ) : (
                          <Link
                            to={`/vong-quay?orderId=${encodeURIComponent(order.id)}`}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-amber-800 font-bold hover:underline"
                          >
                            <Gift className="w-3.5 h-3.5" />
                            <span>Quay vòng quay may mắn</span>
                          </Link>
                        )
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                    <div className="text-left sm:text-right">
                      {order.totalWeightKg ? (
                        <p className="text-xs font-mono tabular-nums text-stone-500">
                          {formatKg(order.totalWeightKg)} kg
                        </p>
                      ) : null}
                      <p className="font-mono tabular-nums text-lg font-bold text-stone-900">
                        {formatCurrency(order.totalAmount)}
                      </p>
                    </div>
                    <ChevronDown
                      className={`w-5 h-5 text-stone-400 transition-transform ${
                        isExpanded ? 'rotate-180' : ''
                      }`}
                    />
                  </div>
                </div>

                {isExpanded && (
                  <div className="px-5 pb-5 pt-4 border-t border-stone-100 bg-stone-50/50 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                      <div className="bg-white border border-stone-200 rounded-xl p-3.5 space-y-1.5">
                        <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
                          Thông tin nhận nấm
                        </p>
                        <p className="font-semibold text-stone-900">
                          {order.customerName || 'Khách đặt tại trại'}
                        </p>
                        {order.customerPhone && (
                          <p className="text-xs font-mono tabular-nums text-stone-600 flex items-center gap-1.5">
                            <Phone className="w-3.5 h-3.5 text-stone-400" />
                            {order.customerPhone}
                          </p>
                        )}
                        {order.customerAddress && (
                          <p className="text-xs text-stone-600 flex items-start gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-stone-400 shrink-0 mt-0.5" />
                            <span>{order.customerAddress}</span>
                          </p>
                        )}
                        {order.voucherCode && (
                          <p className="text-xs text-emerald-800 font-semibold">
                            Mã ưu đãi đã áp dụng: <span className="font-mono">{order.voucherCode}</span>
                          </p>
                        )}
                        {order.note && (
                          <p className="text-xs text-stone-500 pt-1">Ghi chú: {order.note}</p>
                        )}
                      </div>

                      <div className="bg-white border border-stone-200 rounded-xl p-3.5 space-y-2">
                        <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
                          Chi tiết sản lượng
                        </p>
                        {loadingItemsId === order.id ? (
                          <div className="py-2 flex items-center gap-2 text-xs text-stone-500">
                            <Loader2 className="w-4 h-4 animate-spin" /> Đang tải...
                          </div>
                        ) : items.length > 0 ? (
                          <div className="divide-y divide-stone-100">
                            {items.map((item) => (
                              <div key={item.id} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                                <span className="font-semibold text-stone-800 truncate">
                                  {item.productName} ({formatKg(item.quantity)} {item.unit || 'kg'})
                                </span>
                                <span className="font-mono tabular-nums font-bold text-stone-900 shrink-0">
                                  {formatCurrency(Math.round(item.price * item.quantity))}
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-stone-700">{order.itemsSummary}</p>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

    </div>
  );
};
