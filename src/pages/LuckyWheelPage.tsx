import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../components/AuthProvider';
import { LuckyWheel } from '../components/LuckyWheel';
import { formatCurrency } from '../lib/utils';
import { formatKg } from '../lib/farmAssets';
import {
  LUCKY_SPINS_EVENT,
  LocalLuckySpinRecord,
  getGuestOrders,
  getLocalLuckySpins,
  getOrCreateGuestId,
} from '../lib/guestStore';
import {
  ArrowLeft,
  Check,
  Copy,
  Gift,
  Loader2,
  RotateCw,
  ShoppingBag,
  TicketPercent,
} from 'lucide-react';
import toast from 'react-hot-toast';

interface EligibleOrderItem {
  id: string;
  userId: string;
  customerName: string;
  customerPhone: string;
  itemsSummary: string;
  totalWeightKg: number;
  totalAmount: number;
  createdAtMs: number;
}

export const LuckyWheelPage: React.FC = () => {
  const { user, loading: authLoading } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const paramOrderId = searchParams.get('orderId');

  const [orders, setOrders] = useState<EligibleOrderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [spinsByOrderId, setSpinsByOrderId] = useState<Record<string, LocalLuckySpinRecord>>({});
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(paramOrderId);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    if (paramOrderId) {
      setSelectedOrderId(paramOrderId);
    }
  }, [paramOrderId]);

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
      const guestId = getOrCreateGuestId();
      const guestOrders = getGuestOrders().map((o) => ({
        id: o.id,
        userId: guestId,
        customerName: o.customerName || 'Khách đặt nấm',
        customerPhone: o.customerPhone || '',
        itemsSummary: o.itemsSummary || 'Đơn đặt nấm tại trại',
        totalWeightKg: o.totalWeightKg || 0,
        totalAmount: o.totalAmount || 0,
        createdAtMs: o.createdAtIso ? new Date(o.createdAtIso).getTime() : 0,
      }));
      setOrders(guestOrders);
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

    const qOrders = query(collection(db, 'orders'), where('userId', '==', user.uid));
    const unsubOrders = onSnapshot(
      qOrders,
      (snap) => {
        const list: EligibleOrderItem[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data();
          if (data.status === 'cancelled') return;
          list.push({
            id: docSnap.id,
            userId: data.userId || user.uid,
            customerName: data.customerName || user.displayName || 'Khách hàng',
            customerPhone: data.customerPhone || '',
            itemsSummary: data.itemsSummary || 'Đơn đặt nấm tại trại',
            totalWeightKg: Number(data.totalWeightKg) || 0,
            totalAmount: Number(data.totalAmount) || 0,
            createdAtMs: data.createdAt?.toMillis ? data.createdAt.toMillis() : 0,
          });
        });
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setOrders(list);
        setLoading(false);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'orders');
        setLoading(false);
      }
    );

    return () => {
      unsubSpins();
      unsubOrders();
    };
  }, [user, authLoading]);

  const unspunOrders = useMemo(
    () => orders.filter((o) => !spinsByOrderId[o.id]),
    [orders, spinsByOrderId]
  );

  // Auto-select first unspun order if nothing is selected yet
  useEffect(() => {
    if (loading) return;
    if (selectedOrderId) return;
    if (unspunOrders.length > 0) {
      setSelectedOrderId(unspunOrders[0].id);
    } else if (orders.length > 0) {
      setSelectedOrderId(orders[0].id);
    }
  }, [loading, selectedOrderId, unspunOrders, orders]);

  const activeOrder = useMemo(() => {
    if (!selectedOrderId) return null;
    const found = orders.find((o) => o.id === selectedOrderId);
    if (found) return found;
    // Fallback if navigated immediately via ?orderId= before snapshot updates
    if (paramOrderId && selectedOrderId === paramOrderId) {
      return {
        id: paramOrderId,
        userId: user ? user.uid : getOrCreateGuestId(),
        customerName: user?.displayName || 'Khách hàng',
        customerPhone: '',
        itemsSummary: 'Đơn vừa đặt thành công',
        totalWeightKg: 0,
        totalAmount: 0,
        createdAtMs: Date.now(),
      };
    }
    return null;
  }, [selectedOrderId, orders, paramOrderId, user]);

  const wonVouchers = useMemo(() => {
    const list = (Object.values(spinsByOrderId) as LocalLuckySpinRecord[]).filter(
      (s) => s.prizeKey !== 'luck' && Boolean(s.voucherCode)
    );
    return list.sort((a, b) => Number(a.used) - Number(b.used));
  }, [spinsByOrderId]);

  const handleSelectOrder = (orderId: string) => {
    setSelectedOrderId(orderId);
    setSearchParams({ orderId }, { replace: true });
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      toast.success('Đã sao chép mã ưu đãi');
      window.setTimeout(() => setCopiedCode(null), 1800);
    } catch {
      toast.error('Không thể sao chép mã');
    }
  };

  if (authLoading || loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-800" />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto py-6 sm:py-9 space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-stone-200 pb-5">
        <div className="space-y-1.5">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-500 hover:text-stone-900 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Quay lại đặt nấm</span>
          </Link>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
            Vòng Quay May Mắn
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-stone-600">
            <span>Mỗi đơn đặt nấm thành công nhận 1 lượt quay tri ân</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono font-semibold text-emerald-800 tabular-nums">
              {unspunOrders.length > 0
                ? `${unspunOrders.length} lượt chờ quay`
                : 'Chưa có lượt mới'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <Link
            to="/profile/orders"
            className="h-10 px-4 rounded-xl border border-stone-200 bg-white text-stone-800 text-xs font-semibold inline-flex items-center hover:border-stone-400 transition-colors whitespace-nowrap"
          >
            Xem đơn đã đặt
          </Link>
          <Link
            to="/"
            className="h-10 px-4 rounded-xl bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-emerald-900 transition-colors whitespace-nowrap"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Đặt nấm nhận lượt</span>
          </Link>
        </div>
      </div>

      {/* Main 2-Column Interactive Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Full-Size Lucky Wheel Stage */}
        <div className="lg:col-span-8">
          <LuckyWheel
            size="large"
            locked={!activeOrder}
            orderId={activeOrder?.id || ''}
            userId={activeOrder?.userId || ''}
            customerName={activeOrder?.customerName || ''}
            customerPhone={activeOrder?.customerPhone || ''}
          />
        </div>

        {/* Right: Eligible Orders & Voucher Wallet */}
        <div className="lg:col-span-4 space-y-5">
          {/* Eligible Order Turns */}
          <section className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-stone-100 pb-2.5">
              <h2 className="text-sm font-bold text-stone-900 font-display flex items-center gap-2">
                <RotateCw className="w-4 h-4 text-emerald-800" />
                <span>Lượt quay theo đơn</span>
              </h2>
              <span className="text-xs font-mono font-semibold text-stone-500 tabular-nums">
                {unspunOrders.length} chờ quay
              </span>
            </div>

            {orders.length === 0 ? (
              <div className="py-4 text-center space-y-3">
                <p className="text-xs text-stone-500 leading-relaxed">
                  Bạn chưa có đơn đặt nấm nào{user ? '' : ' trên trình duyệt này'}. Đặt từ 0,5 kg nấm sò tươi để nhận ngay 1 lượt quay.
                </p>
                <Link
                  to="/"
                  className="inline-flex h-10 px-4 rounded-xl bg-emerald-800 text-white text-xs font-semibold items-center hover:bg-emerald-900 transition-colors"
                >
                  Đặt nấm hôm nay
                </Link>
              </div>
            ) : (
              <div className="space-y-2 max-h-[300px] overflow-y-auto pr-0.5">
                {orders.slice(0, 8).map((order) => {
                  const spin = spinsByOrderId[order.id];
                  const isSelected = activeOrder?.id === order.id;

                  return (
                    <button
                      key={order.id}
                      type="button"
                      onClick={() => handleSelectOrder(order.id)}
                      className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer space-y-1 ${
                        isSelected
                          ? 'border-emerald-800 bg-emerald-50/50'
                          : 'border-stone-200 bg-[#FAF9F6] hover:border-stone-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-stone-900 tabular-nums">
                          #{order.id.slice(-6).toUpperCase()}
                        </span>
                        <span
                          className={`text-[11px] font-semibold ${
                            spin ? 'text-stone-500' : 'text-emerald-800'
                          }`}
                        >
                          {spin ? 'Đã quay' : 'Chưa quay · Sẵn sàng'}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-stone-700 truncate">
                        {order.itemsSummary}
                      </p>
                      <div className="flex items-center justify-between text-[11px] text-stone-500">
                        <span className="font-mono tabular-nums">
                          {order.totalWeightKg > 0 ? `${formatKg(order.totalWeightKg)} kg · ` : ''}
                          {formatCurrency(order.totalAmount)}
                        </span>
                        {spin && (
                          <span className="font-semibold text-emerald-800 truncate max-w-[140px]">
                            {spin.prizeLabel}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Voucher & Gift Wallet */}
          <section className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-stone-100 pb-2.5">
              <h2 className="text-sm font-bold text-stone-900 font-display flex items-center gap-2">
                <TicketPercent className="w-4 h-4 text-emerald-800" />
                <span>Voucher & Quà của bạn</span>
              </h2>
              <span className="text-xs font-mono font-semibold text-stone-500 tabular-nums">
                {wonVouchers.filter((v) => !v.used).length} khả dụng
              </span>
            </div>

            {wonVouchers.length === 0 ? (
              <div className="py-3 text-xs text-stone-500 flex items-start gap-2">
                <Gift className="w-4 h-4 text-stone-400 shrink-0 mt-0.5" />
                <span>
                  Khi bạn quay trúng voucher 5.000đ, 10.000đ hoặc tặng 1 kg nấm miễn phí, mã thưởng sẽ được lưu tự động tại đây.
                </span>
              </div>
            ) : (
              <div className="space-y-2">
                {wonVouchers.map((v) => (
                  <div
                    key={v.orderId}
                    className={`rounded-xl border p-3 flex items-center justify-between gap-2 ${
                      v.used
                        ? 'bg-stone-50 border-stone-200 opacity-65'
                        : 'bg-emerald-50/60 border-emerald-200'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-stone-900 truncate">{v.prizeLabel}</p>
                      <p className="text-xs font-mono font-semibold text-emerald-800">
                        {v.voucherCode}
                      </p>
                      <p className="text-[11px] text-stone-500">
                        {v.used ? 'Đã sử dụng' : 'Chưa dùng · Áp dụng ở đơn sau'}
                      </p>
                    </div>
                    {!v.used && (
                      <button
                        type="button"
                        onClick={() => handleCopyCode(v.voucherCode)}
                        className="p-2 rounded-lg bg-white border border-emerald-200 text-emerald-800 hover:bg-emerald-100 transition-colors shrink-0 cursor-pointer"
                        title="Sao chép mã"
                        aria-label={`Sao chép mã ${v.voucherCode}`}
                      >
                        {copiedCode === v.voucherCode ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
