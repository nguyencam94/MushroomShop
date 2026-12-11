import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X, ArrowRight } from 'lucide-react';
import { Product } from '../lib/firebase';
import { formatCurrency } from '../lib/utils';
import { formatKg, MUSHROOM_CATEGORIES } from '../lib/farmAssets';

interface SearchBarProps {
  initialQuery?: string;
  products?: Product[];
  placeholder?: string;
  variant?: 'hero' | 'compact';
  className?: string;
  onSearch?: (query: string) => void;
}

const POPULAR_SEARCHES = [
  'Nấm sò trắng',
  'Nấm sò tím',
  'Nấm sò hoàng kim',
  'Nấm đùi gà',
  'Phôi nấm sò',
];

export const SearchBar: React.FC<SearchBarProps> = ({
  initialQuery = '',
  products = [],
  placeholder = 'Tìm nấm sò trắng, nấm sò nâu, nấm đùi gà, bịch phôi...',
  variant = 'hero',
  className = '',
  onSearch,
}) => {
  const [query, setQuery] = useState(initialQuery);
  const [isFocused, setIsFocused] = useState(false);
  const navigate = useNavigate();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleExecuteSearch = (searchVal: string) => {
    const trimmed = searchVal.trim();
    if (!trimmed) return;
    setIsFocused(false);
    inputRef.current?.blur();
    if (onSearch) {
      onSearch(trimmed);
    } else {
      navigate(`/search?q=${encodeURIComponent(trimmed)}`);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleExecuteSearch(query);
  };

  const matchingProducts = useMemo(() => {
    if (!query.trim() || !products.length) return [];
    const lower = query.toLowerCase().trim();
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(lower) ||
          p.category?.toLowerCase().includes(lower) ||
          p.description?.toLowerCase().includes(lower)
      )
      .slice(0, 4);
  }, [query, products]);

  const isHero = variant === 'hero';

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      <form
        onSubmit={handleFormSubmit}
        className="relative z-30 bg-white rounded-xl border border-stone-300 focus-within:border-emerald-800 focus-within:ring-2 focus-within:ring-emerald-800/15 transition-all"
      >
        <div className={`flex items-center gap-2 ${isHero ? 'p-1.5 sm:p-2' : 'p-1'}`}>
          <div className="pl-2.5 text-stone-400 shrink-0">
            <Search className="w-4 h-4" />
          </div>

          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => setIsFocused(true)}
            placeholder={placeholder}
            className={`w-full bg-transparent outline-none text-stone-900 placeholder:text-stone-400 ${
              isHero ? 'text-sm sm:text-base h-9 sm:h-10 font-medium' : 'text-xs sm:text-sm h-8'
            }`}
          />

          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              className="p-1.5 text-stone-400 hover:text-stone-700 rounded-md transition-colors shrink-0"
              title="Xóa tìm kiếm"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          <button
            type="submit"
            className="bg-emerald-800 hover:bg-emerald-900 text-white font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 px-4 py-2 text-xs sm:text-sm"
          >
            Tìm kiếm
          </button>
        </div>
      </form>

      {isFocused && (
        <div className="absolute left-0 right-0 top-full mt-2 bg-white rounded-xl border border-stone-200 shadow-lg z-40 overflow-hidden">
          {query.trim().length > 0 ? (
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between text-xs text-stone-500 font-medium px-1">
                <span>Gợi ý phù hợp ({matchingProducts.length})</span>
                <span>Nhấn Enter để xem tất cả</span>
              </div>

              {matchingProducts.length > 0 ? (
                <div className="divide-y divide-stone-100">
                  {matchingProducts.map((prod) => (
                    <button
                      type="button"
                      key={prod.id}
                      onClick={() => {
                        setIsFocused(false);
                        navigate(`/product/${prod.id}`);
                      }}
                      className="w-full flex items-center justify-between gap-3 py-2.5 px-2 hover:bg-stone-50 rounded-lg text-left transition-colors"
                    >
                      <div className="flex items-center gap-3 overflow-hidden">
                        <img
                          src={prod.imageUrl}
                          alt={prod.name}
                          className="w-10 h-10 rounded-lg object-cover border border-stone-200 shrink-0"
                          referrerPolicy="no-referrer"
                        />
                        <div className="truncate">
                          <p className="text-sm font-semibold text-stone-900 truncate">{prod.name}</p>
                          <p className="text-xs text-stone-500">
                            {prod.category} · Còn {formatKg(prod.stock || 0)} {prod.unit || 'kg'}
                          </p>
                        </div>
                      </div>
                      <span className="text-sm font-semibold text-emerald-800 font-mono tabular-nums shrink-0">
                        {formatCurrency(prod.price)}/{prod.unit || 'kg'}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="py-3 text-center text-xs text-stone-500">
                  Không thấy sản phẩm khớp trực tiếp. Nhấn Tìm kiếm để xem thêm.
                </p>
              )}

              <button
                type="button"
                onClick={() => handleExecuteSearch(query)}
                className="w-full py-2 px-3 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <span>Xem tất cả kết quả cho "{query}"</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="p-4 space-y-4">
              <div>
                <p className="text-xs font-semibold text-stone-500 mb-2">Tìm nhanh theo loại nấm</p>
                <div className="flex flex-wrap gap-2">
                  {POPULAR_SEARCHES.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => {
                        setQuery(item);
                        handleExecuteSearch(item);
                      }}
                      className="px-3 py-1.5 bg-stone-100 hover:bg-emerald-50 text-stone-700 hover:text-emerald-900 rounded-lg text-xs font-medium transition-colors"
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-stone-100">
                <p className="text-xs font-semibold text-stone-500 mb-2">Danh mục tại trại</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {MUSHROOM_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setQuery(cat);
                        handleExecuteSearch(cat);
                      }}
                      className="p-2 text-left bg-stone-50 hover:bg-stone-100 rounded-lg text-xs font-medium text-stone-800 transition-colors"
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
