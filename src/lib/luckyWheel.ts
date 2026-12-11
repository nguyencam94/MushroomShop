export type LuckyPrizeKey = 'luck' | 'voucher_5k' | 'voucher_10k' | 'free_1kg';

export interface LuckyPrizeDefinition {
  key: LuckyPrizeKey;
  label: string;
  shortLabel: string;
  probability: number; // 0..1
  percentText: string;
  discountAmount: number;
  freeKg: number;
  codePrefix: string;
  description: string;
}

export interface WheelSlice {
  index: number;
  prizeKey: LuckyPrizeKey;
  label: string;
  bg: string;
  textColor: string;
}

export interface LuckySpinResult {
  orderId: string;
  userId: string;
  customerName: string;
  customerPhone: string;
  prizeKey: LuckyPrizeKey;
  prizeLabel: string;
  discountAmount: number;
  freeKg: number;
  voucherCode: string;
  used: boolean;
  usedOrderId: string;
  createdAtIso?: string;
}

export const LUCKY_PRIZES: Record<LuckyPrizeKey, LuckyPrizeDefinition> = {
  luck: {
    key: 'luck',
    label: 'Chúc bạn may mắn lần sau',
    shortLabel: 'Chúc may mắn',
    probability: 0.5,
    percentText: '50%',
    discountAmount: 0,
    freeKg: 0,
    codePrefix: '',
    description: 'Cảm ơn bạn đã ủng hộ Trại Nấm Sò! Hẹn bạn lượt quay ở đơn tiếp theo.',
  },
  voucher_5k: {
    key: 'voucher_5k',
    label: 'Voucher 5.000đ',
    shortLabel: 'Voucher 5K',
    probability: 0.3,
    percentText: '30%',
    discountAmount: 5000,
    freeKg: 0,
    codePrefix: 'NAM5K',
    description: 'Giảm trực tiếp 5.000đ cho đơn đặt nấm tiếp theo tại trại.',
  },
  voucher_10k: {
    key: 'voucher_10k',
    label: 'Voucher 10.000đ',
    shortLabel: 'Voucher 10K',
    probability: 0.15,
    percentText: '15%',
    discountAmount: 10000,
    freeKg: 0,
    codePrefix: 'NAM10K',
    description: 'Giảm trực tiếp 10.000đ cho đơn đặt nấm tiếp theo tại trại.',
  },
  free_1kg: {
    key: 'free_1kg',
    label: 'Tặng 1 kg nấm miễn phí',
    shortLabel: 'Tặng 1 kg nấm',
    probability: 0.05,
    percentText: '5%',
    discountAmount: 0,
    freeKg: 1,
    codePrefix: 'NAM1KG',
    description: 'Tặng kèm 1 kg nấm sò tươi miễn phí khi đặt đơn tiếp theo.',
  },
};

export const LUCKY_PRIZE_LIST: LuckyPrizeDefinition[] = [
  LUCKY_PRIZES.free_1kg,
  LUCKY_PRIZES.voucher_10k,
  LUCKY_PRIZES.voucher_5k,
  LUCKY_PRIZES.luck,
];

// 8 equal 45-degree wedges arranged harmoniously around the wheel
export const WHEEL_SLICES: WheelSlice[] = [
  { index: 0, prizeKey: 'luck', label: 'May mắn lần sau', bg: '#F5F5F4', textColor: '#1C1917' },
  { index: 1, prizeKey: 'voucher_5k', label: 'Voucher 5.000đ', bg: '#065F46', textColor: '#FFFFFF' },
  { index: 2, prizeKey: 'luck', label: 'May mắn lần sau', bg: '#E7E5E4', textColor: '#1C1917' },
  { index: 3, prizeKey: 'voucher_10k', label: 'Voucher 10.000đ', bg: '#B45309', textColor: '#FFFFFF' },
  { index: 4, prizeKey: 'luck', label: 'May mắn lần sau', bg: '#F5F5F4', textColor: '#1C1917' },
  { index: 5, prizeKey: 'voucher_5k', label: 'Voucher 5.000đ', bg: '#047857', textColor: '#FFFFFF' },
  { index: 6, prizeKey: 'luck', label: 'May mắn lần sau', bg: '#E7E5E4', textColor: '#1C1917' },
  { index: 7, prizeKey: 'free_1kg', label: 'Tặng 1 kg nấm', bg: '#9A3412', textColor: '#FFFFFF' },
];

export function rollWeightedPrize(): LuckyPrizeDefinition {
  const r = Math.random();
  if (r < 0.5) return LUCKY_PRIZES.luck; // 50%
  if (r < 0.8) return LUCKY_PRIZES.voucher_5k; // 30%
  if (r < 0.95) return LUCKY_PRIZES.voucher_10k; // 15%
  return LUCKY_PRIZES.free_1kg; // 5%
}

export function pickSliceIndexForPrize(prizeKey: LuckyPrizeKey): number {
  const candidates = WHEEL_SLICES.filter((s) => s.prizeKey === prizeKey);
  const picked = candidates[Math.floor(Math.random() * candidates.length)];
  return picked.index;
}

export function generateVoucherCode(prizeKey: LuckyPrizeKey): string {
  const prefix = LUCKY_PRIZES[prizeKey].codePrefix;
  if (!prefix) return '';
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}-${suffix}`;
}

export function computeTargetRotation(currentRotation: number, sliceIndex: number): number {
  const sliceAngle = 360 / WHEEL_SLICES.length; // 45 deg
  const centerAngle = sliceIndex * sliceAngle + sliceAngle / 2;
  // Safe inner jitter within [-12, +12] degrees so pointer never stops near a boundary
  const jitter = (Math.random() - 0.5) * 24;
  const targetMod = (360 - (centerAngle + jitter) + 360) % 360;
  const currentMod = ((currentRotation % 360) + 360) % 360;
  const delta = (targetMod - currentMod + 360) % 360;
  return currentRotation + 5 * 360 + delta;
}
