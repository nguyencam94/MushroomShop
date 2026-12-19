import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Product } from '../lib/firebase';
import { formatCurrency } from '../lib/utils';
import { formatKg } from '../lib/farmAssets';
import { ShoppingBag, Sprout, Trash2, SlidersHorizontal } from 'lucide-react';

interface ProductCardProps {
  product: Product;
  onQuickOrder?: (product: Product) => void;
  isAdmin?: boolean;
  onDeleteProduct?: (product: Product) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onQuickOrder,
  isAdmin = false,
  onDeleteProduct,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const unit = product.unit || 'kg';
  const remaining = product.stock ?? 0;
  const dailyTotal = Math.max(product.dailyHarvestQty ?? remaining, remaining);
  const soldCount = product.soldCount ?? 0;
  const ratio = dailyTotal > 0 ? Math.min(100, Math.round((remaining / dailyTotal) * 100)) : 0;
  const isOutOfStock = remaining <= 0;
  const isLowStock = remaining > 0 && remaining <= 3;

  return (
    <article className="group bg-white border border-stone-200 rounded-2xl overflow-hidden flex flex-row sm:flex-col transition-transform duration-200 sm:hover:-translate-y-0.5 active:scale-[0.99] sm:active:scale-100">
      {/* Compact square thumbnail on mobile, 4:3 image on tablet/desktop */}
      <Link
        to={`/product/${product.id}`}
        className="block relative w-[108px] min-h-[108px] shrink-0 sm:w-full sm:aspect-[4/3] bg-stone-100 overflow-hidden"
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
          <div className="w-full h-full bg-gradient-to-br from-stone-100 to-stone-200 flex flex-col items-center justify-center p-3 text-center">
            <Sprout className="w-7 h-7 sm:w-8 sm:h-8 text-emerald-800/60 mb-1" />
            <span className="hidden sm:inline text-xs font-medium text-stone-600">{product.name}</span>
          </div>
        )}
      </Link>

      {/* Essential Info + Stock + Purchase Count + Order CTA */}
      <div className="p-3 sm:p-5 flex flex-col flex-grow justify-between gap-2.5 sm:gap-4 min-w-0">
        <div className="space-y-1">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-0.5 sm:gap-3">
            <h3 className="text-[13.5px] sm:text-lg font-bold sm:font-semibold text-stone-900 leading-snug line-clamp-1">
              <Link to={`/product/${product.id}`} className="hover:text-emerald-800 transition-colors">
                {product.name}
              </Link>
            </h3>
            <p className="text-sm sm:text-base font-bold text-emerald-900 sm:text-stone-900 font-mono tabular-nums shrink-0">
              {formatCurrency(product.price)}
              <span className="text-[11px] sm:text-xs font-normal text-stone-500">/{unit}</span>
            </p>
          </div>
        </div>

        {/* Remaining Stock & Purchase Count */}
        <div className="space-y-1.5 sm:space-y-2.5 sm:pt-2.5 sm:border-t sm:border-stone-100">
          <div className="flex items-center justify-between text-[11px] sm:text-sm gap-2">
            <span
              className={`font-semibold font-mono tabular-nums truncate ${
                isOutOfStock ? 'text-red-700' : isLowStock ? 'text-amber-700' : 'text-emerald-800'
              }`}
            >
              {isOutOfStock
                ? 'Hết hàng'
                : `Còn ${formatKg(remaining)} ${unit}`}
            </span>

            <span className="text-stone-500 font-medium font-mono tabular-nums shrink-0">
              {soldCount} lượt mua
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

        {/* Order Button */}
        <div className="space-y-2">
          <button
            type="button"
            disabled={isOutOfStock}
            onClick={() => onQuickOrder && onQuickOrder(product)}
            className="w-full h-9 sm:h-auto sm:py-3.5 px-3 sm:px-5 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xl text-xs sm:text-base font-bold flex items-center justify-center gap-1.5 sm:gap-2 transition-colors disabled:bg-stone-200 disabled:text-stone-500 whitespace-nowrap cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5 sm:w-5 sm:h-5 shrink-0" />
            <span>{isOutOfStock ? 'Hết hàng' : 'Đặt hàng'}</span>
          </button>

          {isAdmin && (
            <div className="flex items-center justify-between pt-1.5 sm:pt-2 border-t border-stone-100 text-[11px] sm:text-xs">
              <Link
                to="/admin?tab=products"
                className="inline-flex items-center gap-1 font-semibold text-stone-600 hover:text-emerald-800 transition-colors"
              >
                <SlidersHorizontal className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span>Quản lý</span>
              </Link>
              {onDeleteProduct && (
                <button
                  type="button"
                  onClick={() => onDeleteProduct(product)}
                  className="inline-flex items-center gap-1 font-semibold text-red-700 hover:text-red-800 hover:underline transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                  <span>Xóa</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
};
