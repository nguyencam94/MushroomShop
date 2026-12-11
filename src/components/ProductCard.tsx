import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Product } from '../lib/firebase';
import { formatCurrency } from '../lib/utils';
import { formatKg } from '../lib/farmAssets';
import { ShoppingBag, Sprout } from 'lucide-react';

interface ProductCardProps {
  product: Product;
  onQuickOrder?: (product: Product) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product, onQuickOrder }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const unit = product.unit || 'kg';
  const remaining = product.stock ?? 0;
  const dailyTotal = Math.max(product.dailyHarvestQty ?? remaining, remaining);
  const soldCount = product.soldCount ?? 0;
  const ratio = dailyTotal > 0 ? Math.min(100, Math.round((remaining / dailyTotal) * 100)) : 0;
  const isOutOfStock = remaining <= 0;
  const isLowStock = remaining > 0 && remaining <= 3;

  return (
    <article className="group bg-white border border-stone-200 rounded-2xl overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5">
      {/* 4:3 Product Image */}
      <Link
        to={`/product/${product.id}`}
        className="block relative aspect-[4/3] bg-stone-100 overflow-hidden"
      >
        {!imgFailed && product.imageUrl ? (
          <img
            src={product.imageUrl}
            alt={product.name}
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-stone-100 to-stone-200 flex flex-col items-center justify-center p-4 text-center">
            <Sprout className="w-8 h-8 text-emerald-800/60 mb-2" />
            <span className="text-xs font-medium text-stone-600">{product.name}</span>
          </div>
        )}
      </Link>

      {/* Essential Info + Stock + Purchase Count + Large Order CTA */}
      <div className="p-4 sm:p-5 flex flex-col flex-grow justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-base sm:text-lg font-semibold text-stone-900 leading-snug line-clamp-1">
              <Link to={`/product/${product.id}`} className="hover:text-emerald-800 transition-colors">
                {product.name}
              </Link>
            </h3>
            <p className="text-base font-bold text-stone-900 font-mono tabular-nums shrink-0">
              {formatCurrency(product.price)}
              <span className="text-xs font-normal text-stone-500">/{unit}</span>
            </p>
          </div>
        </div>

        {/* Remaining Stock & Purchase Count */}
        <div className="space-y-2.5 pt-2.5 border-t border-stone-100">
          <div className="flex items-center justify-between text-xs sm:text-sm gap-2">
            <span
              className={`font-semibold font-mono tabular-nums ${
                isOutOfStock ? 'text-red-700' : isLowStock ? 'text-amber-700' : 'text-emerald-800'
              }`}
            >
              {isOutOfStock
                ? 'Hết hàng hôm nay'
                : `Còn ${formatKg(remaining)} ${unit}`}
            </span>

            <span className="text-stone-500 font-medium font-mono tabular-nums shrink-0">
              {soldCount} lượt đã mua
            </span>
          </div>

          <div className="w-full h-1.5 bg-stone-100 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isOutOfStock ? 'bg-red-500' : isLowStock ? 'bg-amber-500' : 'bg-emerald-700'
              }`}
              style={{ width: `${ratio}%` }}
            />
          </div>
        </div>

        {/* 1 Large Order Button */}
        <button
          type="button"
          disabled={isOutOfStock}
          onClick={() => onQuickOrder && onQuickOrder(product)}
          className="w-full py-3.5 px-5 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xl text-sm sm:text-base font-bold flex items-center justify-center gap-2 transition-colors disabled:bg-stone-200 disabled:text-stone-500 whitespace-nowrap cursor-pointer"
        >
          <ShoppingBag className="w-5 h-5 shrink-0" />
          <span>{isOutOfStock ? 'Hết hàng' : 'Đặt hàng'}</span>
        </button>
      </div>
    </article>
  );
};
