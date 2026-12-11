import React, { useEffect, useState, useMemo } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { collection, query, orderBy, onSnapshot } from 'firebase/firestore';
import { db, Product } from '../lib/firebase';
import { ProductCard } from '../components/ProductCard';
import { SearchBar } from '../components/SearchBar';
import { QuickOrderModal } from '../components/QuickOrderModal';
import { isMushroomProduct } from '../lib/farmAssets';
import { Loader2, ArrowLeft, ShoppingBag } from 'lucide-react';

export const SearchResults: React.FC = () => {
  const [searchParams] = useSearchParams();
  const queryParam = searchParams.get('q') || '';
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [quickOrderProduct, setQuickOrderProduct] = useState<Product | null>(null);

  useEffect(() => {
    const q = query(collection(db, 'products'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const prods: Product[] = [];
        snapshot.forEach((docSnap) => {
          const item = { id: docSnap.id, ...docSnap.data() } as Product;
          if (isMushroomProduct(item)) {
            prods.push(item);
          }
        });
        setProducts(prods);
        setLoading(false);
      },
      (error) => {
        console.error('SearchResults onSnapshot error:', error);
        setLoading(false);
      }
    );

    return unsubscribe;
  }, []);

  const filteredProducts = useMemo(() => {
    if (!queryParam) return products;
    const lowerQuery = queryParam.toLowerCase();
    return products.filter(
      (product) =>
        product.name.toLowerCase().includes(lowerQuery) ||
        product.category?.toLowerCase().includes(lowerQuery) ||
        product.description.toLowerCase().includes(lowerQuery)
    );
  }, [products, queryParam]);

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-800" />
        <p className="text-stone-500 text-sm font-medium">Đang tìm nấm phù hợp...</p>
      </div>
    );
  }

  return (
    <div className="py-8 sm:py-10 space-y-8">
      <header className="space-y-4">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm font-medium text-stone-600 hover:text-emerald-800 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Quay lại bảng sản lượng hôm nay
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-bold text-stone-900 font-display">
              Kết quả cho: <span className="text-emerald-800">"{queryParam}"</span>
            </h1>
            <p className="text-sm text-stone-500">
              Tìm thấy <span className="font-mono font-semibold text-stone-900">{filteredProducts.length}</span> loại nấm phù hợp
            </p>
          </div>

          <div className="w-full sm:w-80">
            <SearchBar
              variant="compact"
              initialQuery={queryParam}
              products={products}
              placeholder="Tìm loại nấm khác..."
            />
          </div>
        </div>
      </header>

      {filteredProducts.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-stone-300 space-y-4 px-4">
          <ShoppingBag className="w-10 h-10 text-stone-300 mx-auto" />
          <div className="space-y-1">
            <h3 className="text-lg font-semibold text-stone-900">Không tìm thấy sản phẩm nào</h3>
            <p className="text-sm text-stone-500 max-w-md mx-auto">
              Hiện trại không có loại nấm khớp với "{queryParam}". Bạn có thể xem toàn bộ mẻ nấm hôm nay.
            </p>
          </div>
          <Link
            to="/"
            className="inline-flex items-center gap-2 bg-emerald-800 text-white px-5 py-2.5 rounded-lg text-sm font-semibold hover:bg-emerald-900 transition-colors"
          >
            Xem tất cả nấm hôm nay
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
          {filteredProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              onQuickOrder={(p) => setQuickOrderProduct(p)}
            />
          ))}
        </div>
      )}

      <QuickOrderModal
        product={quickOrderProduct}
        onClose={() => setQuickOrderProduct(null)}
      />
    </div>
  );
};
