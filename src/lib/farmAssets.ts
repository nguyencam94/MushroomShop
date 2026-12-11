import heroFarmImg from '../assets/images/hero_oyster_mushroom_farm_1796969837877.jpg';
import whiteOysterImg from '../assets/images/mushroom_white_oyster_1796969835756.jpg';
import greyOysterImg from '../assets/images/mushroom_grey_oyster_1796969838412.jpg';
import goldenPinkOysterImg from '../assets/images/mushroom_golden_pink_oyster_1796969836692.jpg';
import kingOysterImg from '../assets/images/mushroom_king_oyster_1796969838856.jpg';
import growBagImg from '../assets/images/mushroom_grow_bag_1796969839768.jpg';

export const FARM_ASSETS = {
  heroFarm: heroFarmImg,
  whiteOyster: whiteOysterImg,
  greyOyster: greyOysterImg,
  goldenPinkOyster: goldenPinkOysterImg,
  kingOyster: kingOysterImg,
  growBag: growBagImg,
};

export const MUSHROOM_CATEGORIES = [
  'Nấm Sò Trắng',
  'Nấm Sò Tím / Xám',
  'Nấm Sò Hoàng Kim',
  'Nấm Đùi Gà',
  'Combo Lẩu Nấm',
  'Phôi Nấm Tự Trồng',
];

export const MUSHROOM_PRESET_IMAGES = [
  { label: 'Nấm Sò Trắng Tươi', url: whiteOysterImg },
  { label: 'Nấm Sò Xám / Nâu', url: greyOysterImg },
  { label: 'Nấm Sò Vàng & Hồng', url: goldenPinkOysterImg },
  { label: 'Nấm Đùi Gà (Sò Vua)', url: kingOysterImg },
  { label: 'Bịch Phôi Nấm Sò', url: growBagImg },
  { label: 'Nhà Trại Nấm Sò', url: heroFarmImg },
];

export function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatKg(qty: number): string {
  if (Number.isInteger(qty)) return `${qty}`;
  return qty.toFixed(1).replace(/\.0$/, '');
}

const LEGACY_NON_MUSHROOM_CATEGORIES = [
  'đặc sản vùng miền',
  'đặc sản',
  'vùng miền',
  'trái cây',
  'rau củ',
  'gạo',
  'hải sản',
  'đồ khô',
  'gia vị',
  'thực phẩm chế biến',
];

export function isMushroomProduct(product: { name?: string; category?: string }): boolean {
  const cat = (product.category || '').trim().toLowerCase();
  const name = (product.name || '').trim().toLowerCase();

  if (LEGACY_NON_MUSHROOM_CATEGORIES.some((legacy) => cat.includes(legacy))) {
    return false;
  }
  if (MUSHROOM_CATEGORIES.some((c) => c.toLowerCase() === cat)) {
    return true;
  }
  return cat.includes('nấm') || cat.includes('phôi') || name.includes('nấm') || name.includes('phôi');
}
