import React, { useEffect, useRef, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  LUCKY_PRIZES,
  LUCKY_PRIZE_LIST,
  WHEEL_SLICES,
  computeTargetRotation,
  generateVoucherCode,
  pickSliceIndexForPrize,
  rollWeightedPrize,
} from '../lib/luckyWheel';
import {
  LUCKY_SPINS_EVENT,
  LocalLuckySpinRecord,
  getLocalAvailableVouchers,
  getLocalSpinForOrder,
  saveLocalLuckySpin,
} from '../lib/guestStore';
import { Gift, Copy, Check, RotateCw, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';

export interface LuckyWheelProps {
  orderId: string;
  userId: string;
  customerName: string;
  customerPhone: string;
  compact?: boolean;
  size?: 'default' | 'large';
  locked?: boolean;
  onSpinComplete?: (result: LocalLuckySpinRecord) => void;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function createSlicePath(cx: number, cy: number, r: number, startAngle: number, endAngle: number): string {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

function playSpinAudio(type: 'start' | 'win' | 'luck') {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    if (type === 'start') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(640, now + 0.12);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);
    } else if (type === 'win') {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const t = now + idx * 0.08;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.07, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.26);
      });
    } else {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(392, now);
      osc.frequency.exponentialRampToValueAtTime(311.13, now + 0.22);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
    }
  } catch {
    // Ignore blocked audio contexts
  }
}

export const LuckyWheel: React.FC<LuckyWheelProps> = ({
  orderId,
  userId,
  customerName,
  customerPhone,
  compact = false,
  size = 'default',
  locked = false,
  onSpinComplete,
}) => {
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [checkingExisting, setCheckingExisting] = useState(!locked);
  const [result, setResult] = useState<LocalLuckySpinRecord | null>(null);
  const [copied, setCopied] = useState(false);
  const spinTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    setResult(null);
    setCopied(false);

    if (locked || !orderId) {
      setCheckingExisting(false);
      return;
    }

    setCheckingExisting(true);
    const checkExistingSpin = async () => {
      const localExisting = getLocalSpinForOrder(orderId);
      if (localExisting) {
        if (active) {
          setResult(localExisting);
          setCheckingExisting(false);
        }
        return;
      }

      if (!userId.startsWith('guest_')) {
        try {
          const snap = await getDoc(doc(db, 'luckySpins', orderId));
          if (snap.exists() && active) {
            const data = snap.data();
            const existingRecord: LocalLuckySpinRecord = {
              orderId: data.orderId || orderId,
              userId: data.userId || userId,
              prizeKey: data.prizeKey,
              prizeLabel: data.prizeLabel,
              discountAmount: Number(data.discountAmount) || 0,
              freeKg: Number(data.freeKg) || 0,
              voucherCode: data.voucherCode || '',
              used: Boolean(data.used),
              usedOrderId: data.usedOrderId || '',
              createdAtIso: new Date().toISOString(),
            };
            saveLocalLuckySpin(existingRecord);
            setResult(existingRecord);
          }
        } catch {
          // Document does not exist yet or unreadable
        }
      }
      if (active) setCheckingExisting(false);
    };

    checkExistingSpin();
    return () => {
      active = false;
      if (spinTimeoutRef.current) {
        window.clearTimeout(spinTimeoutRef.current);
      }
    };
  }, [orderId, userId, locked]);

  const handleSpin = () => {
    if (locked || !orderId || spinning || result || checkingExisting) return;

    const prize = rollWeightedPrize();
    const sliceIdx = pickSliceIndexForPrize(prize.key);
    const nextRotation = computeTargetRotation(rotation, sliceIdx);
    const voucherCode = generateVoucherCode(prize.key);

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const durationMs = reducedMotion ? 250 : 4200;

    setSpinning(true);
    setRotation(nextRotation);
    playSpinAudio('start');

    const record: LocalLuckySpinRecord = {
      orderId,
      userId,
      prizeKey: prize.key,
      prizeLabel: prize.label,
      discountAmount: prize.discountAmount,
      freeKg: prize.freeKg,
      voucherCode,
      used: false,
      usedOrderId: '',
      createdAtIso: new Date().toISOString(),
    };

    spinTimeoutRef.current = window.setTimeout(async () => {
      try {
        await setDoc(doc(db, 'luckySpins', orderId), {
          orderId,
          userId,
          customerName: (customerName || 'Khách hàng').slice(0, 100),
          customerPhone: (customerPhone || '').slice(0, 25),
          prizeKey: record.prizeKey,
          prizeLabel: record.prizeLabel,
          discountAmount: record.discountAmount,
          freeKg: record.freeKg,
          voucherCode: record.voucherCode,
          used: false,
          usedOrderId: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        console.error('Could not save luckySpin to Firestore:', err);
      }

      saveLocalLuckySpin(record);
      setResult(record);
      setSpinning(false);
      playSpinAudio(prize.key === 'luck' ? 'luck' : 'win');
      if (onSpinComplete) onSpinComplete(record);

      if (prize.key === 'luck') {
        toast('Chúc bạn may mắn lần sau!');
      } else {
        toast.success(`Chúc mừng! Bạn trúng ${prize.label}`);
      }
    }, durationMs);
  };

  const copyCode = async () => {
    if (!result?.voucherCode) return;
    try {
      await navigator.clipboard.writeText(result.voucherCode);
      setCopied(true);
      toast.success('Đã sao chép mã ưu đãi');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Không thể sao chép mã');
    }
  };

  const wonPrize = result && result.prizeKey !== 'luck';
  const wheelSizeClass =
    size === 'large'
      ? 'w-[280px] h-[280px] sm:w-[340px] sm:h-[340px]'
      : 'w-[256px] h-[256px] sm:w-[290px] sm:h-[290px]';

  return (
    <div className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-6 space-y-5 text-left">
      <div className="flex items-start justify-between gap-3 border-b border-stone-100 pb-3.5">
        <div>
          <p className="text-xs font-semibold text-emerald-800 flex items-center gap-1.5">
            <Gift className="w-4 h-4 shrink-0" />
            <span>
              {locked || !orderId
                ? 'Thể lệ: 1 lượt quay cho mỗi đơn hàng thành công'
                : `Quà tri ân đơn hàng #${orderId.slice(-6).toUpperCase()}`}
            </span>
          </p>
          <h2 className="text-base sm:text-lg font-bold text-stone-900 font-display mt-0.5">
            Vòng Quay May Mắn Trại Nấm
          </h2>
        </div>
        <span className="text-xs font-mono font-semibold text-stone-500 shrink-0 tabular-nums">
          {locked || !orderId ? 'Chưa mở khóa' : result ? 'Đã quay (1/1)' : 'Còn 1 lượt'}
        </span>
      </div>

      <div className={`grid grid-cols-1 ${compact ? '' : 'md:grid-cols-12'} gap-6 items-center`}>
        {/* Wheel Stage */}
        <div className={`${compact ? '' : 'md:col-span-7'} flex flex-col items-center justify-center`}>
          <div className={`relative ${wheelSizeClass} select-none`}>
            {/* Fixed Top Pointer */}
            <div
              className="absolute left-1/2 -top-2 -translate-x-1/2 z-20 pointer-events-none"
              aria-hidden="true"
            >
              <svg width="28" height="30" viewBox="0 0 28 30" fill="none">
                <path
                  d="M14 29L3 6C2.2 4.2 3.5 2 5.5 2H22.5C24.5 2 25.8 4.2 25 6L14 29Z"
                  fill="#1C1917"
                  stroke="#FAF9F6"
                  strokeWidth="2.5"
                />
              </svg>
            </div>

            {/* Rotating SVG Wheel */}
            <div
              className="w-full h-full rounded-full"
              style={{
                transform: `rotate(${rotation}deg)`,
                transition: spinning
                  ? 'transform 4200ms cubic-bezier(0.12, 0.85, 0.18, 1)'
                  : 'none',
                willChange: 'transform',
              }}
            >
              <svg viewBox="0 0 320 320" className="w-full h-full drop-shadow-md">
                {/* Outer Bezel */}
                <circle cx="160" cy="160" r="156" fill="#1C1917" />
                <circle cx="160" cy="160" r="147" fill="#FAF9F6" />

                {/* 8 Equal Wedges */}
                {WHEEL_SLICES.map((slice) => {
                  const start = slice.index * 45;
                  const end = start + 45;
                  const mid = start + 22.5;
                  const pathD = createSlicePath(160, 160, 144, start, end);

                  return (
                    <g key={slice.index}>
                      <path
                        d={pathD}
                        fill={slice.bg}
                        stroke="#FFFFFF"
                        strokeWidth="2"
                      />
                      <g transform={`rotate(${mid} 160 160)`}>
                        <text
                          x="160"
                          y="48"
                          fill={slice.textColor}
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight="700"
                          fontFamily="Montserrat, sans-serif"
                        >
                          {slice.prizeKey === 'luck' ? (
                            <>
                              <tspan x="160" dy="0">Chúc may</tspan>
                              <tspan x="160" dy="13">mắn lần sau</tspan>
                            </>
                          ) : slice.prizeKey === 'free_1kg' ? (
                            <>
                              <tspan x="160" dy="0">Tặng 1 kg</tspan>
                              <tspan x="160" dy="13">nấm miễn phí</tspan>
                            </>
                          ) : slice.prizeKey === 'voucher_10k' ? (
                            <>
                              <tspan x="160" dy="0">Voucher</tspan>
                              <tspan x="160" dy="13">10.000đ</tspan>
                            </>
                          ) : (
                            <>
                              <tspan x="160" dy="0">Voucher</tspan>
                              <tspan x="160" dy="13">5.000đ</tspan>
                            </>
                          )}
                        </text>
                      </g>
                    </g>
                  );
                })}

                {/* Rim Pegs */}
                {WHEEL_SLICES.map((slice) => {
                  const pinPos = polarToCartesian(160, 160, 150.5, slice.index * 45);
                  return (
                    <circle
                      key={`pin-${slice.index}`}
                      cx={pinPos.x}
                      cy={pinPos.y}
                      r="3"
                      fill="#F59E0B"
                    />
                  );
                })}
              </svg>
            </div>

            {/* Center Spin Hub */}
            <button
              type="button"
              onClick={handleSpin}
              disabled={locked || !orderId || spinning || Boolean(result) || checkingExisting}
              aria-label="Quay vòng quay may mắn"
              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-full bg-stone-900 hover:bg-emerald-800 text-white border-4 border-[#FAF9F6] shadow-lg flex flex-col items-center justify-center font-bold text-xs tracking-wide transition-colors disabled:bg-stone-600 disabled:cursor-default cursor-pointer"
            >
              <RotateCw className={`w-4 h-4 mb-0.5 ${spinning ? 'animate-spin' : ''}`} />
              <span>{locked || !orderId ? 'KHÓA' : result ? 'XONG' : spinning ? '...' : 'QUAY'}</span>
            </button>
          </div>
        </div>

        {/* Result or Prize Table */}
        <div className={`${compact ? '' : 'md:col-span-5'} space-y-3`}>
          {locked || !orderId ? (
            <div className="rounded-xl p-4 border border-stone-200 bg-[#FAF9F6] space-y-3">
              <p className="text-xs font-semibold text-stone-700">
                Bạn chưa có lượt quay nào đang chờ
              </p>
              <p className="text-xs text-stone-600 leading-relaxed">
                Hãy đặt mua nấm sò tươi hôm nay (dưới dạng khách hoặc tài khoản Google) để nhận ngay 1 lượt quay may mắn cho mỗi đơn thành công.
              </p>
              <Link
                to="/"
                className="w-full h-11 px-4 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xl text-sm font-bold flex items-center justify-center transition-colors"
              >
                Đặt nấm nhận lượt quay
              </Link>
            </div>
          ) : result ? (
            <div
              className={`rounded-xl p-4 border space-y-2.5 ${
                wonPrize
                  ? 'bg-emerald-50 border-emerald-200'
                  : 'bg-[#FAF9F6] border-stone-200'
              }`}
            >
              <p className={`text-xs font-semibold ${wonPrize ? 'text-emerald-800' : 'text-stone-500'}`}>
                {wonPrize ? 'Chúc mừng bạn đã trúng thưởng' : 'Kết quả lượt quay'}
              </p>
              <p className="text-lg font-bold text-stone-900 font-display leading-snug">
                {result.prizeLabel}
              </p>
              <p className="text-xs text-stone-600 leading-relaxed">
                {LUCKY_PRIZES[result.prizeKey]?.description}
              </p>

              {wonPrize && result.voucherCode && (
                <div className="pt-1 space-y-2">
                  <div className="flex items-center justify-between gap-2 bg-white border border-emerald-200 rounded-lg px-3 py-2">
                    <span className="font-mono font-bold text-sm text-emerald-900 tracking-wide">
                      {result.voucherCode}
                    </span>
                    <button
                      type="button"
                      onClick={copyCode}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:underline cursor-pointer shrink-0"
                    >
                      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied ? 'Đã chép' : 'Sao chép'}</span>
                    </button>
                  </div>
                  <p className="text-[11px] text-emerald-900/80">
                    Mã đã lưu tự động — bạn có thể chọn dùng ngay ở lần đặt nấm tiếp theo.
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <button
                type="button"
                onClick={handleSpin}
                disabled={spinning || checkingExisting}
                className="w-full h-12 px-5 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <RotateCw className={`w-4 h-4 ${spinning ? 'animate-spin' : ''}`} />
                <span>{spinning ? 'Đang quay...' : 'Bấm quay nhận quà ngay'}</span>
              </button>

              <div className="bg-[#FAF9F6] border border-stone-200 rounded-xl p-3.5 space-y-1.5">
                <p className="text-[11px] font-bold text-stone-500 uppercase tracking-wider">
                  Cơ cấu giải thưởng
                </p>
                <div className="divide-y divide-stone-200/70 text-xs">
                  {LUCKY_PRIZE_LIST.map((item) => (
                    <div key={item.key} className="py-1.5 flex items-center justify-between gap-2">
                      <span className="font-medium text-stone-800">{item.label}</span>
                      <span className="font-mono font-bold text-stone-700 tabular-nums shrink-0">
                        {item.percentText}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface LuckyWheelModalProps {
  orderId: string | null;
  userId: string;
  customerName: string;
  customerPhone: string;
  onClose: () => void;
  onSpinComplete?: (result: LocalLuckySpinRecord) => void;
}

export const LuckyWheelModal: React.FC<LuckyWheelModalProps> = ({
  orderId,
  userId,
  customerName,
  customerPhone,
  onClose,
  onSpinComplete,
}) => {
  if (!orderId) return null;

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4">
      <div onClick={onClose} className="absolute inset-0 bg-stone-950/60 backdrop-blur-xs" />
      <div className="relative z-10 w-full max-w-2xl bg-white rounded-2xl border border-stone-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-4 py-3 sm:px-6 sm:py-4 border-b border-stone-200 bg-[#FAF9F6]">
          <h3 className="text-base sm:text-lg font-bold text-stone-900 font-display">
            Vòng quay may mắn sau mua hàng
          </h3>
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
          <LuckyWheel
            orderId={orderId}
            userId={userId}
            customerName={customerName}
            customerPhone={customerPhone}
            onSpinComplete={onSpinComplete}
          />
        </div>
      </div>
    </div>
  );
};

export function useAvailableVouchers(userUid?: string | null) {
  const [vouchers, setVouchers] = useState<LocalLuckySpinRecord[]>([]);

  useEffect(() => {
    let active = true;
    const syncLocal = () => {
      if (!userUid) {
        if (active) setVouchers(getLocalAvailableVouchers());
      }
    };

    const loadSignedInVouchers = async () => {
      if (!userUid) {
        syncLocal();
        return;
      }

      try {
        const q = query(
          collection(db, 'luckySpins'),
          where('userId', '==', userUid),
          limit(50)
        );
        const snap = await getDocs(q);
        const remoteList: LocalLuckySpinRecord[] = [];
        snap.forEach((d) => {
          const data = d.data();
          if (!data.used && data.voucherCode && data.prizeKey !== 'luck') {
            remoteList.push({
              orderId: data.orderId || d.id,
              userId: data.userId,
              prizeKey: data.prizeKey,
              prizeLabel: data.prizeLabel,
              discountAmount: Number(data.discountAmount) || 0,
              freeKg: Number(data.freeKg) || 0,
              voucherCode: data.voucherCode,
              used: Boolean(data.used),
              usedOrderId: data.usedOrderId || '',
              createdAtIso: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : '',
            });
          }
        });
        if (active) setVouchers(remoteList);
      } catch {
        if (active) setVouchers(getLocalAvailableVouchers());
      }
    };

    loadSignedInVouchers();
    window.addEventListener(LUCKY_SPINS_EVENT, loadSignedInVouchers);
    return () => {
      active = false;
      window.removeEventListener(LUCKY_SPINS_EVENT, loadSignedInVouchers);
    };
  }, [userUid]);

  return vouchers;
}
