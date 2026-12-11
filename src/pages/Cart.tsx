import React, { useEffect, useState } from 'react';
import {
  collection,
  query,
  onSnapshot,
  deleteDoc,
  doc,
  updateDoc,
  serverTimestamp,
  getDoc,
  increment,
  writeBatch,
} from 'firebase/firestore';
import { db, CartItem } from '../lib/firebase';
import { useAuth } from '../components/AuthProvider';
import { formatCurrency } from '../lib/utils';
import { formatKg } from '../lib/farmAssets';
import {
  GUEST_CART_EVENT,
  clearGuestCart,
  getGuestCart,
  getGuestContact,
  getOrCreateGuestId,
  markLocalVoucherUsed,
  removeFromGuestCart,
  saveGuestContact,
  saveGuestOrder,
  updateGuestCartQty,
} from '../lib/guestStore';
import { useAvailableVouchers } from '../components/LuckyWheel';
import { Trash2, Plus, Minus, ArrowRight, ShoppingBag, Loader2, CheckCircle2, TicketPercent, Gift } from 'lucide-react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';

const DELIVERY_SLOTS = [
  'Giao sáng (8:00 - 11:30)',
  'Giao chiều (14:00 - 17:30)',
  'Tới lấy trực tiếp tại trại',
];

export const Cart: React.FC = () => {
  const { user, profile } = useAuth();
  const availableVouchers = useAvailableVouchers(user?.uid);
  const [items, setItems] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [deliverySlot, setDeliverySlot] = useState(DELIVERY_SLOTS[0]);
  const [note, setNote] = useState('');
  const [selectedVoucherOrderId, setSelectedVoucherOrderId] = useState('');
  const [completedOrder, setCompletedOrder] = useState<{
    id: string;
    userId: string;
    name: string;
    phone: string;
    finalAmount: number;
    bonusGift: string;
  } | null>(null);

  useEffect(() => {
    if (user || profile) {
      setCustomerName((prev) => prev || profile?.fullName || profile?.nickname || user?.displayName || '');
      setCustomerPhone((prev) => prev || profile?.phoneNumber || '');
      setCustomerAddress((prev) => prev || profile?.address || '');
    } else {
      const saved = getGuestContact();
      setCustomerName((prev) => prev || saved.customerName);
      setCustomerPhone((prev) => prev || saved.customerPhone);
      setCustomerAddress((prev) => prev || saved.customerAddress);
    }
  }, [user, profile]);

  useEffect(() => {
    if (!user) {
      setItems(getGuestCart());
      setLoading(false);
      const syncGuestCart = () => setItems(getGuestCart());
      window.addEventListener(GUEST_CART_EVENT, syncGuestCart);
      window.addEventListener('storage', syncGuestCart);
      return () => {
        window.removeEventListener(GUEST_CART_EVENT, syncGuestCart);
        window.removeEventListener('storage', syncGuestCart);
      };
    }

    const q = query(collection(db, 'users', user.uid, 'cart'));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const cartItems: CartItem[] = [];
        snapshot.forEach((docSnap) => {
          cartItems.push({ id: docSnap.id, ...docSnap.data() } as CartItem);
        });
        setItems(cartItems);
        setLoading(false);
      },
      (error) => {
        console.error('Cart onSnapshot error:', error);
        setLoading(false);
      }
    );

    return unsubscribe;
  }, [user]);

  const updateQuantity = async (itemId: string, delta: number) => {
    if (!user) {
      updateGuestCartQty(itemId, delta);
      return;
    }
    const itemRef = doc(db, 'users', user.uid, 'cart', itemId);
    const item = items.find((i) => i.id === itemId);
    if (!item) return;

    const nextQty = Math.round((item.quantity + delta) * 10) / 10;
    if (nextQty <= 0) {
      await deleteDoc(itemRef);
    } else {
      await updateDoc(itemRef, {
        quantity: nextQty,
      });
    }
  };

  const removeItem = async (itemId: string) => {
    if (!user) {
      removeFromGuestCart(itemId);
      toast.success('Đã xóa khỏi giỏ hàng');
      return;
    }
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'cart', itemId));
      toast.success('Đã xóa khỏi giỏ hàng');
    } catch {
      toast.error('Không thể xóa sản phẩm');
    }
  };

  const total = items.reduce((acc, item) => acc + item.price * item.quantity, 0);
  const selectedVoucher = availableVouchers.find((v) => v.orderId === selectedVoucherOrderId) || null;
  const discountAmount = selectedVoucher ? Math.min(Math.round(total), selectedVoucher.discountAmount) : 0;
  const finalTotal = Math.max(0, Math.round(total) - discountAmount);
  const bonusGift = selectedVoucher && selectedVoucher.freeKg > 0 ? 'Tặng 1 kg nấm miễn phí' : '';

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) return;

    const nameClean = customerName.trim();
    const phoneClean = customerPhone.trim();
    const addressClean = customerAddress.trim();
    const noteClean = note.trim();

    if (!nameClean) {
      toast.error('Vui lòng nhập tên người nhận');
      return;
    }
    if (phoneClean.length < 6) {
      toast.error('Vui lòng nhập số điện thoại hợp lệ (ít nhất 6 số)');
      return;
    }
    if (addressClean.length < 3) {
      toast.error('Vui lòng nhập địa chỉ nhận nấm');
      return;
    }

    setCheckoutLoading(true);
    try {
      const isGuestOrder = !user;
      const orderUserId = user ? user.uid : getOrCreateGuestId();
      const sellerIds = Array.from(new Set(items.map((item) => item.sellerId || 'admin')));
      const summary = items.map((i) => `${i.productName} (${formatKg(i.quantity)} ${i.unit || 'kg'})`).join(', ');
      const totalWeightKg = items.reduce(
        (sum, i) => sum + (!i.unit || i.unit === 'kg' || i.unit === 'cân' ? i.quantity : 0),
        0
      );

      // Read current stock values before building atomic writeBatch
      const stockUpdates: { productId: string; nextStock: number }[] = [];
      for (const item of items) {
        if (item.productId) {
          try {
            const pSnap = await getDoc(doc(db, 'products', item.productId));
            if (pSnap.exists()) {
              const currStock = Number(pSnap.data().stock ?? 0);
              const nextStock = Math.max(0, Math.round((currStock - item.quantity) * 10) / 10);
              stockUpdates.push({ productId: item.productId, nextStock });
            }
          } catch (stockErr) {
            console.warn('Could not read stock for', item.productId, stockErr);
          }
        }
      }

      const orderRef = doc(collection(db, 'orders'));
      const batch = writeBatch(db);
      const voucherCode = selectedVoucher?.voucherCode || '';

      batch.set(orderRef, {
        userId: orderUserId,
        userName: nameClean,
        userEmail: user?.email || '',
        customerName: nameClean,
        customerPhone: phoneClean,
        customerAddress: addressClean,
        deliverySlot,
        note: noteClean,
        itemsSummary: summary.slice(0, 500),
        totalWeightKg,
        totalAmount: finalTotal,
        voucherCode,
        discountAmount,
        bonusGift,
        status: 'pending',
        sellerIds,
        isGuest: isGuestOrder,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      for (const item of items) {
        const itemRef = doc(collection(db, 'orders', orderRef.id, 'items'));
        batch.set(itemRef, {
          productId: item.productId || 'unknown',
          productName: item.productName || 'Nấm sò',
          price: Number(item.price) || 0,
          unit: item.unit || 'kg',
          quantity: Number(item.quantity) || 1,
          imageUrl: item.imageUrl || '',
          sellerId: item.sellerId || 'admin',
        });

        if (user && item.id) {
          batch.delete(doc(db, 'users', user.uid, 'cart', item.id));
        }
      }

      for (const upd of stockUpdates) {
        batch.update(doc(db, 'products', upd.productId), {
          stock: upd.nextStock,
          soldCount: increment(1),
          updatedAt: serverTimestamp(),
        });
      }

      if (selectedVoucher && selectedVoucher.userId === orderUserId) {
        batch.update(doc(db, 'luckySpins', selectedVoucher.orderId), {
          used: true,
          usedOrderId: orderRef.id,
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();

      if (selectedVoucher) {
        markLocalVoucherUsed(selectedVoucher.orderId, orderRef.id);
      }

      if (isGuestOrder) {
        clearGuestCart();
        saveGuestContact({
          customerName: nameClean,
          customerPhone: phoneClean,
          customerAddress: addressClean,
        });
        saveGuestOrder({
          id: orderRef.id,
          customerName: nameClean,
          customerPhone: phoneClean,
          customerAddress: addressClean,
          deliverySlot,
          note: noteClean,
          itemsSummary: summary,
          totalWeightKg,
          totalAmount: finalTotal,
          createdAtIso: new Date().toISOString(),
          items: items.map((i) => ({
            productId: i.productId || '',
            productName: i.productName,
            price: Number(i.price) || 0,
            unit: i.unit || 'kg',
            quantity: Number(i.quantity) || 1,
          })),
        });
      }

      setCompletedOrder({
        id: orderRef.id,
        userId: orderUserId,
        name: nameClean,
        phone: phoneClean,
        finalAmount: finalTotal,
        bonusGift,
      });
      toast.success('Đã đặt hàng thành công! Hãy quay vòng quay may mắn nhé.');
    } catch (error) {
      console.error('Checkout error:', error);
      toast.error('Có lỗi xảy ra khi đặt hàng, vui lòng kiểm tra lại thông tin');
    } finally {
      setCheckoutLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-800" />
      </div>
    );
  }

  if (completedOrder) {
    return (
      <div className="max-w-lg mx-auto my-10 text-center p-7 sm:p-8 bg-white border border-stone-200 rounded-2xl space-y-6">
        <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-800 flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-9 h-9" />
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl font-bold text-stone-900 font-display">
            Đặt hàng thành công
          </h2>
          <p className="text-sm text-stone-600 leading-relaxed">
            Mã đơn <span className="font-mono font-semibold">#{completedOrder.id.slice(-6).toUpperCase()}</span> ·{' '}
            <span className="font-mono font-bold text-emerald-800">{formatCurrency(completedOrder.finalAmount)}</span>
            {completedOrder.bonusGift ? ` · ${completedOrder.bonusGift}` : ''}
          </p>
        </div>

        <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 space-y-3 text-left">
          <p className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
            <Gift className="w-4 h-4 text-amber-700 shrink-0" />
            <span>Bạn có 1 lượt quay Vòng Quay May Mắn</span>
          </p>
          <p className="text-xs text-amber-900/90 leading-relaxed">
            Quay ngay để nhận Voucher 5.000đ, 10.000đ hoặc 1 kg nấm miễn phí cho đơn hàng tiếp theo.
          </p>
          <Link
            to={`/vong-quay?orderId=${encodeURIComponent(completedOrder.id)}`}
            className="w-full h-11 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors"
          >
            <Gift className="w-4 h-4" />
            <span>Chơi Vòng Quay May Mắn ngay</span>
          </Link>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 pt-1">
          <Link
            to="/profile/orders"
            className="flex-1 py-2.5 px-4 bg-stone-900 text-white rounded-xl text-xs font-semibold hover:bg-stone-800 transition-colors"
          >
            Xem đơn đã đặt
          </Link>
          <Link
            to="/"
            className="flex-1 py-2.5 px-4 bg-stone-100 text-stone-800 rounded-xl text-xs font-semibold hover:bg-stone-200 transition-colors"
          >
            Về trang chủ
          </Link>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="text-center py-20 bg-white border border-stone-200 rounded-2xl mt-10 px-4 space-y-5">
        <ShoppingBag className="w-12 h-12 text-stone-300 mx-auto" />
        <div className="space-y-1">
          <h2 className="text-2xl font-bold text-stone-900 font-display">Giỏ hàng đang trống</h2>
          <p className="text-sm text-stone-500 max-w-sm mx-auto">
            Xem các mẻ nấm sò thu hoạch sáng nay và chọn số cân bạn cần.
          </p>
        </div>
        <Link
          to="/"
          className="inline-flex items-center gap-2 bg-emerald-800 text-white px-6 py-3 rounded-xl text-sm font-semibold hover:bg-emerald-900 transition-colors"
        >
          Xem nấm thu hoạch hôm nay
        </Link>
      </div>
    );
  }

  return (
    <div className="py-8 sm:py-10 flex flex-col lg:flex-row gap-8 lg:gap-12">
      <div className="flex-grow space-y-5">
        <div className="flex items-baseline justify-between border-b border-stone-200 pb-4">
          <h1 className="text-2xl sm:text-3xl font-bold text-stone-900 font-display">
            Giỏ hàng đặt nấm
          </h1>
          <span className="text-sm text-stone-500 font-mono tabular-nums">{items.length} loại</span>
        </div>

        <div className="space-y-3">
          {items.map((item) => {
            const unit = item.unit || 'kg';
            const itemKey = item.id || item.productId;
            return (
              <div
                key={itemKey}
                className="flex flex-wrap sm:flex-nowrap items-center gap-4 p-4 bg-white border border-stone-200 rounded-2xl"
              >
                <div className="w-20 h-20 bg-stone-100 rounded-xl overflow-hidden shrink-0 border border-stone-200">
                  <img
                    src={item.imageUrl}
                    alt={item.productName}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                </div>

                <div className="flex-grow min-w-0">
                  <Link
                    to={`/product/${item.productId}`}
                    className="text-base font-semibold text-stone-900 hover:text-emerald-800 transition-colors line-clamp-1"
                  >
                    {item.productName}
                  </Link>
                  <p className="text-sm font-mono font-semibold text-emerald-800 mt-0.5 tabular-nums">
                    {formatCurrency(item.price)} / {unit}
                  </p>
                </div>

                <div className="flex items-center gap-2 bg-stone-100 p-1 rounded-lg">
                  <button
                    type="button"
                    onClick={() => updateQuantity(itemKey, -0.5)}
                    className="w-8 h-8 bg-white rounded-md flex items-center justify-center text-stone-700"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-14 text-center font-mono text-xs font-bold text-stone-900 tabular-nums">
                    {formatKg(item.quantity)} {unit}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateQuantity(itemKey, 0.5)}
                    className="w-8 h-8 bg-white rounded-md flex items-center justify-center text-stone-700"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => removeItem(itemKey)}
                  className="p-2 text-stone-400 hover:text-red-600 rounded-lg transition-colors"
                  aria-label="Xóa sản phẩm"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <div className="w-full lg:w-[400px] shrink-0">
        <form
          onSubmit={handleCheckout}
          className="sticky top-24 bg-white border border-stone-200 p-6 rounded-2xl space-y-5"
        >
          <div className="border-b border-stone-100 pb-3">
            <h2 className="text-lg font-bold text-stone-900 font-display">
              Thông tin nhận nấm & Đặt hàng
            </h2>
            {!user && (
              <p className="text-xs text-stone-500 mt-0.5">
                Đặt trực tiếp dưới dạng khách không cần tài khoản Google
              </p>
            )}
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-700">Tên người nhận *</label>
              <input
                type="text"
                required
                maxLength={100}
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="VD: Chị Lan"
                className="w-full h-10 bg-stone-50 border border-stone-200 rounded-lg px-3 text-sm outline-none focus:border-emerald-800"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-700">Số điện thoại *</label>
              <input
                type="tel"
                required
                maxLength={25}
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="VD: 0912 345 678"
                className="w-full h-10 bg-stone-50 border border-stone-200 rounded-lg px-3 text-sm outline-none focus:border-emerald-800 font-mono"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-700">Địa chỉ nhận hàng *</label>
              <input
                type="text"
                required
                maxLength={300}
                value={customerAddress}
                onChange={(e) => setCustomerAddress(e.target.value)}
                placeholder="Số nhà, ngõ/đường, phường/xã..."
                className="w-full h-10 bg-stone-50 border border-stone-200 rounded-lg px-3 text-sm outline-none focus:border-emerald-800"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-700">Khung giờ giao hàng</label>
              <select
                value={deliverySlot}
                onChange={(e) => setDeliverySlot(e.target.value)}
                className="w-full h-10 bg-stone-50 border border-stone-200 rounded-lg px-3 text-sm outline-none focus:border-emerald-800"
              >
                {DELIVERY_SLOTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-700">Ghi chú</label>
              <input
                type="text"
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="VD: Nhặt sạch gốc, gọi trước khi giao..."
                className="w-full h-10 bg-stone-50 border border-stone-200 rounded-lg px-3 text-sm outline-none focus:border-emerald-800"
              />
            </div>
          </div>

          {availableVouchers.length > 0 && (
            <div className="space-y-1.5 bg-amber-50/70 border border-amber-200 rounded-xl p-3">
              <label className="text-xs font-semibold text-amber-950 flex items-center gap-1.5">
                <TicketPercent className="w-4 h-4 text-amber-700" />
                <span>Áp dụng quà / voucher vòng quay ({availableVouchers.length})</span>
              </label>
              <select
                value={selectedVoucherOrderId}
                onChange={(e) => setSelectedVoucherOrderId(e.target.value)}
                className="w-full h-9 bg-white border border-amber-200 rounded-lg px-2.5 text-xs font-semibold text-stone-800 outline-none focus:border-emerald-800"
              >
                <option value="">Không dùng ưu đãi</option>
                {availableVouchers.map((v) => (
                  <option key={v.orderId} value={v.orderId}>
                    {v.voucherCode} — {v.prizeLabel}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="pt-3 border-t border-stone-100 space-y-2 text-sm">
            <div className="flex justify-between text-stone-600">
              <span>Tạm tính</span>
              <span className="font-mono tabular-nums">{formatCurrency(total)}</span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-emerald-800 font-medium">
                <span>Giảm giá voucher</span>
                <span className="font-mono tabular-nums">-{formatCurrency(discountAmount)}</span>
              </div>
            )}
            {bonusGift && (
              <div className="flex justify-between text-amber-800 font-medium">
                <span>Quà tặng kèm</span>
                <span>{bonusGift}</span>
              </div>
            )}
            <div className="flex justify-between text-stone-600">
              <span>Giao trong ngày</span>
              <span className="text-emerald-800 font-medium">Miễn phí gần trại</span>
            </div>
            <div className="flex justify-between items-baseline pt-2 border-t border-stone-100">
              <span className="font-semibold text-stone-900">Tổng thanh toán</span>
              <span className="text-2xl font-bold text-emerald-800 font-mono tabular-nums">
                {formatCurrency(finalTotal)}
              </span>
            </div>
          </div>

          <button
            type="submit"
            disabled={checkoutLoading}
            className="w-full h-12 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:bg-stone-300 cursor-pointer"
          >
            {checkoutLoading ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <>
                <span>Xác nhận đặt nấm</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
