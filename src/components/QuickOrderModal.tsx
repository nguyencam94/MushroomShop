import React, { useState, useEffect } from 'react';
import { Product, db, loginWithGoogle } from '../lib/firebase';
import { useAuth } from './AuthProvider';
import { formatCurrency } from '../lib/utils';
import { formatKg } from '../lib/farmAssets';
import {
  getGuestContact,
  getOrCreateGuestId,
  markLocalVoucherUsed,
  saveGuestContact,
  saveGuestOrder,
} from '../lib/guestStore';
import { useAvailableVouchers } from './LuckyWheel';
import { collection, doc, increment, serverTimestamp, writeBatch } from 'firebase/firestore';
import { X, Plus, Minus, Loader2, CheckCircle2, LogIn, TicketPercent, Gift } from 'lucide-react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';

interface QuickOrderModalProps {
  product: Product | null;
  initialQty?: number;
  onClose: () => void;
}

const DELIVERY_SLOTS = [
  'Giao sáng (8:00 - 11:30)',
  'Giao chiều (14:00 - 17:30)',
  'Tới lấy trực tiếp tại trại',
];

export const QuickOrderModal: React.FC<QuickOrderModalProps> = ({
  product,
  initialQty = 1,
  onClose,
}) => {
  const { user, profile } = useAuth();
  const availableVouchers = useAvailableVouchers(user?.uid);
  const [quantity, setQuantity] = useState<number>(initialQty);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [deliverySlot, setDeliverySlot] = useState(DELIVERY_SLOTS[0]);
  const [note, setNote] = useState('');
  const [selectedVoucherOrderId, setSelectedVoucherOrderId] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<{
    id: string;
    userId: string;
    name: string;
    phone: string;
    finalAmount: number;
    voucherCode: string;
    bonusGift: string;
  } | null>(null);

  useEffect(() => {
    if (product) {
      const maxStock = product.stock ?? 0;
      const safeQty = maxStock > 0 ? Math.min(initialQty, maxStock) : 1;
      setQuantity(safeQty);
      setConfirmedOrder(null);
      setSelectedVoucherOrderId('');
    }
  }, [product, initialQty]);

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

  if (!product) return null;

  const unit = product.unit || 'kg';
  const remainingStock = product.stock ?? 0;
  const isOutOfStock = remainingStock <= 0;
  const quickWeights = [0.5, 1, 2, 5].filter((w) => w <= remainingStock);
  const selectedVoucher = availableVouchers.find((v) => v.orderId === selectedVoucherOrderId) || null;
  const subtotal = Math.round(product.price * quantity);
  const discountAmount = selectedVoucher ? Math.min(subtotal, selectedVoucher.discountAmount) : 0;
  const finalAmount = Math.max(0, subtotal - discountAmount);
  const bonusGift = selectedVoucher && selectedVoucher.freeKg > 0 ? 'Tặng 1 kg nấm miễn phí' : '';

  const handleStep = (delta: number) => {
    const next = Math.round((quantity + delta) * 10) / 10;
    if (next < 0.5) return;
    if (next > remainingStock) return;
    setQuantity(next);
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isOutOfStock || quantity > remainingStock) {
      toast.error('Số lượng đặt vượt quá sản lượng còn lại hôm nay');
      return;
    }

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

    setSubmitting(true);
    try {
      const isGuestOrder = !user;
      const orderUserId = user ? user.uid : getOrCreateGuestId();
      const summary = `${product.name} (${formatKg(quantity)} ${unit})`;
      const weightKg = unit === 'kg' || unit === 'cân' ? quantity : 0;
      const sellerId = product.sellerId || 'admin';
      const voucherCode = selectedVoucher?.voucherCode || '';

      const orderRef = doc(collection(db, 'orders'));
      const itemRef = doc(collection(db, 'orders', orderRef.id, 'items'));
      const batch = writeBatch(db);

      batch.set(orderRef, {
        userId: orderUserId,
        userName: nameClean,
        userEmail: user?.email || '',
        customerName: nameClean,
        customerPhone: phoneClean,
        customerAddress: addressClean,
        deliverySlot,
        note: noteClean,
        itemsSummary: summary,
        totalWeightKg: weightKg,
        totalAmount: finalAmount,
        voucherCode,
        discountAmount,
        bonusGift,
        status: 'pending',
        sellerIds: [sellerId],
        isGuest: isGuestOrder,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(itemRef, {
        productId: product.id || 'unknown',
        productName: product.name,
        price: Number(product.price) || 0,
        unit,
        quantity,
        imageUrl: product.imageUrl || '',
        sellerId,
      });

      if (product.id) {
        const nextStock = Math.max(0, Math.round((remainingStock - quantity) * 10) / 10);
        batch.update(doc(db, 'products', product.id), {
          stock: nextStock,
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
          totalWeightKg: weightKg,
          totalAmount: finalAmount,
          createdAtIso: new Date().toISOString(),
          items: [
            {
              productId: product.id || '',
              productName: product.name,
              price: Number(product.price) || 0,
              unit,
              quantity,
            },
          ],
        });
      }

      setConfirmedOrder({
        id: orderRef.id,
        userId: orderUserId,
        name: nameClean,
        phone: phoneClean,
        finalAmount,
        voucherCode,
        bonusGift,
      });
      toast.success('Đã gửi đơn đặt nấm thành công! Hãy quay vòng quay may mắn nhé.');
    } catch (error) {
      console.error('Quick order error:', error);
      toast.error('Không thể tạo đơn hàng, vui lòng kiểm tra lại thông tin và thử lại');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4">
      <div
        onClick={onClose}
        className="absolute inset-0 bg-stone-950/60 backdrop-blur-xs"
      />
      <div className="relative z-10 w-full max-w-lg bg-white rounded-2xl border border-stone-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-4 py-3 sm:px-6 sm:py-4 border-b border-stone-200 bg-[#FAF9F6]">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-stone-900 font-display">
              {confirmedOrder ? 'Đặt nấm thành công' : 'Đặt mua nấm tươi hôm nay'}
            </h3>
            <p className="text-xs text-stone-500">
              {confirmedOrder
                ? `Mã đơn #${confirmedOrder.id.slice(-6).toUpperCase()}`
                : `${product.name} · Còn ${formatKg(remainingStock)} ${unit}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-stone-400 hover:text-stone-700 rounded-lg transition-colors"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto">
          {confirmedOrder ? (
            <div className="text-center py-4 space-y-5">
              <div className="w-14 h-14 bg-emerald-50 text-emerald-800 rounded-full flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div className="space-y-2">
                <h4 className="text-lg font-bold text-stone-900 font-display">
                  Đơn #{confirmedOrder.id.slice(-6).toUpperCase()} đã gửi tới chủ trại
                </h4>
                <p className="text-sm text-stone-600">
                  {product.name} ({formatKg(quantity)} {unit}) ·{' '}
                  <span className="font-mono font-bold text-emerald-800">
                    {formatCurrency(confirmedOrder.finalAmount)}
                  </span>
                  {confirmedOrder.bonusGift ? ` · ${confirmedOrder.bonusGift}` : ''}
                </p>
                <p className="text-xs text-stone-500">
                  Giao đến: {customerAddress} ({deliverySlot})
                </p>
              </div>

              <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 space-y-3 text-left">
                <p className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                  <Gift className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>Bạn nhận được 1 lượt chơi Vòng Quay May Mắn</span>
                </p>
                <p className="text-xs text-amber-900/90 leading-relaxed">
                  Có cơ hội trúng Voucher 5.000đ, Voucher 10.000đ hoặc Tặng 1 kg nấm miễn phí cho đơn tiếp theo.
                </p>
                <Link
                  to={`/vong-quay?orderId=${encodeURIComponent(confirmedOrder.id)}`}
                  onClick={onClose}
                  className="w-full h-11 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <Gift className="w-4 h-4" />
                  <span>Mở trang Vòng Quay May Mắn</span>
                </Link>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <Link
                  to="/profile/orders"
                  onClick={onClose}
                  className="flex-1 py-2.5 px-4 bg-stone-900 text-white rounded-xl text-xs font-semibold hover:bg-stone-800 transition-colors text-center"
                >
                  Xem đơn đã đặt
                </Link>
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 py-2.5 px-4 bg-stone-100 text-stone-800 rounded-xl text-xs font-semibold hover:bg-stone-200 transition-colors cursor-pointer"
                >
                  Đóng & tiếp tục xem nấm
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmitOrder} className="space-y-5">
              {/* Product Summary */}
              <div className="flex items-center gap-4 p-3 bg-[#FAF9F6] rounded-xl border border-stone-200">
                <img
                  src={product.imageUrl}
                  alt={product.name}
                  className="w-16 h-16 rounded-lg object-cover shrink-0 border border-stone-200"
                  referrerPolicy="no-referrer"
                />
                <div className="flex-grow min-w-0">
                  <p className="font-semibold text-stone-900 truncate">{product.name}</p>
                  <p className="text-sm font-mono font-semibold text-emerald-800 tabular-nums">
                    {formatCurrency(product.price)} / {unit}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs text-stone-500">Còn lại</p>
                  <p className="text-sm font-mono font-semibold text-stone-900 tabular-nums">
                    {formatKg(remainingStock)} {unit}
                  </p>
                </div>
              </div>

              {/* Weight Selector */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-stone-700">
                    Chọn số lượng đặt ({unit})
                  </label>
                  <span className="text-sm font-mono font-bold text-emerald-800 tabular-nums">
                    Tạm tính: {formatCurrency(product.price * quantity)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5">
                    {quickWeights.map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setQuantity(w)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold border transition-colors ${
                          quantity === w
                            ? 'bg-emerald-800 text-white border-emerald-800'
                            : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400'
                        }`}
                      >
                        {w} {unit}
                      </button>
                    ))}
                  </div>

                  <div className="inline-flex items-center gap-2 bg-stone-100 p-1 rounded-lg">
                    <button
                      type="button"
                      onClick={() => handleStep(-0.5)}
                      disabled={quantity <= 0.5}
                      className="w-8 h-8 bg-white rounded-md flex items-center justify-center text-stone-700 disabled:opacity-40"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-14 text-center font-mono text-sm font-bold text-stone-900 tabular-nums">
                      {formatKg(quantity)} {unit}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleStep(0.5)}
                      disabled={quantity >= remainingStock}
                      className="w-8 h-8 bg-white rounded-md flex items-center justify-center text-stone-700 disabled:opacity-40"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Guest / Signed-in Delivery Form (Always Open, No Login Required) */}
              {!user && (
                <div className="flex items-center justify-between gap-2 text-xs text-stone-600 bg-stone-50 border border-stone-200 rounded-xl px-3.5 py-2.5">
                  <span>Đặt hàng nhanh không cần đăng nhập Google</span>
                  <button
                    type="button"
                    onClick={() => loginWithGoogle()}
                    className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline shrink-0"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Đăng nhập</span>
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-stone-700">Khung giờ nhận nấm</label>
                  <select
                    value={deliverySlot}
                    onChange={(e) => setDeliverySlot(e.target.value)}
                    className="w-full h-10 bg-stone-50 border border-stone-200 rounded-lg px-3 text-sm outline-none focus:border-emerald-800"
                  >
                    {DELIVERY_SLOTS.map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-stone-700">Ghi chú (tùy chọn)</label>
                  <input
                    type="text"
                    maxLength={500}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="VD: Nhặt sạch gốc, gọi trước..."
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

              <button
                type="submit"
                disabled={submitting || isOutOfStock}
                className="w-full h-12 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:bg-stone-300 cursor-pointer"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  `Xác nhận đặt ${formatKg(quantity)} ${unit} · ${formatCurrency(finalAmount)}`
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
