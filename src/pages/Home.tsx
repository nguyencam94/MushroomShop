import React, { useEffect, useState, useMemo } from 'react';
import { collection, query, orderBy, onSnapshot, addDoc, serverTimestamp, deleteDoc, doc } from 'firebase/firestore';
import { db, Product, loginWithGoogle, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../components/AuthProvider';
import { useSettings } from '../components/SettingsProvider';
import { ProductCard } from '../components/ProductCard';
import { SearchBar } from '../components/SearchBar';
import { QuickOrderModal } from '../components/QuickOrderModal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ProductComments } from '../components/ProductComments';
import { FARM_ASSETS, formatKg, getTodayDateString, isMushroomProduct, MUSHROOM_CATEGORIES } from '../lib/farmAssets';
import { formatCurrency } from '../lib/utils';
import { Loader2, Sprout, SlidersHorizontal, ShoppingBag, Plus, Minus, ArrowRight, PenLine, Save, X, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';

export const Home: React.FC = () => {
  const { user, profile } = useAuth();
  const { settings, updateSettings } = useSettings();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('Tất cả');
  const [featuredId, setFeaturedId] = useState<string | null>(null);
  const [featuredQty, setFeaturedQty] = useState<number>(1);
  const [featuredImgFailed, setFeaturedImgFailed] = useState(false);
  const [quickOrderProduct, setQuickOrderProduct] = useState<Product | null>(null);
  const [quickOrderInitialQty, setQuickOrderInitialQty] = useState<number>(1);
  const [editingIntro, setEditingIntro] = useState(false);
  const [introExpanded, setIntroExpanded] = useState(false);
  const [introTitleDraft, setIntroTitleDraft] = useState('');
  const [introTextDraft, setIntroTextDraft] = useState('');
  const [savingIntro, setSavingIntro] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<Product | null>(null);
  const [deletingProduct, setDeletingProduct] = useState(false);

  const isAdmin = profile?.role === 'admin' || user?.email === 'nguyencam94@gmail.com';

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
        console.error('Products onSnapshot error:', error);
        setLoading(false);
      }
    );

    return unsubscribe;
  }, []);

  const featuredProduct = useMemo(() => {
    if (products.length === 0) return null;
    if (featuredId) {
      const found = products.find((p) => p.id === featuredId);
      if (found) return found;
    }
    return products.find((p) => (p.stock ?? 0) > 0) || products[0];
  }, [products, featuredId]);

  useEffect(() => {
    setFeaturedImgFailed(false);
    if (featuredProduct) {
      const stock = featuredProduct.stock ?? 0;
      setFeaturedQty((prev) => {
        if (stock <= 0) return 1;
        if (prev > stock) return Math.max(0.5, stock);
        return prev;
      });
    }
  }, [featuredProduct?.id, featuredProduct?.stock]);

  const seedMushroomFarmData = async () => {
    if (!user) {
      toast.error('Vui lòng đăng nhập tài khoản chủ trại để tạo mẻ nấm mẫu');
      loginWithGoogle();
      return;
    }
    setSeeding(true);
    const today = getTodayDateString();
    const samples = [
      {
        name: 'Nấm Sò Trắng Tươi (Hái sáng)',
        description:
          'Nấm sò trắng cánh dày, giòn ngọt tự nhiên, hái mới lúc 5h sáng trên giá thể mùn cưa cao su sạch. Phù hợp nấu canh, xào tỏi, nhúng lẩu hoặc tẩm bột chiên giòn.',
        price: 55000,
        unit: 'kg',
        stock: 15,
        soldCount: 0,
        dailyHarvestQty: 15,
        harvestDate: today,
        harvestBatch: 'Đợt sáng sớm (05:30)',
        imageUrl: FARM_ASSETS.whiteOyster,
        category: 'Nấm Sò Trắng',
        sellerId: user.uid,
        sellerName: 'Trại Nấm Sò',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      {
        name: 'Nấm Sò Tím / Xám Hữu Cơ',
        description:
          'Nấm sò xám nâu thịt dai, vị ngọt đậm đà và thơm mùi gỗ tự nhiên. Được tưới bằng nước giếng khoan lọc sạch, không thuốc kích thích tăng trưởng.',
        price: 65000,
        unit: 'kg',
        stock: 12,
        soldCount: 0,
        dailyHarvestQty: 12,
        harvestDate: today,
        harvestBatch: 'Đợt sáng sớm (05:30)',
        imageUrl: FARM_ASSETS.greyOyster,
        category: 'Nấm Sò Tím / Xám',
        sellerId: user.uid,
        sellerName: 'Trại Nấm Sò',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      {
        name: 'Nấm Sò Hoàng Kim & Hồng',
        description:
          'Dòng nấm sò màu vàng rực và hồng phấn tự nhiên, giàu chất chống oxy hóa và đạm thực vật. Rất hợp làm món xào chay hoặc lẩu nấm.',
        price: 90000,
        unit: 'kg',
        stock: 10,
        soldCount: 0,
        dailyHarvestQty: 10,
        harvestDate: today,
        harvestBatch: 'Đợt sáng nay (06:30)',
        imageUrl: FARM_ASSETS.goldenPinkOyster,
        category: 'Nấm Sò Hoàng Kim',
        sellerId: user.uid,
        sellerName: 'Trại Nấm Sò',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      {
        name: 'Nấm Đùi Gà Tươi (Sò Vua)',
        description:
          'Thân nấm trắng chắc, mập mạp, khi nướng hoặc áp chảo có độ giòn sần sật hấp dẫn như bào ngư. Thu hoạch nguyên cụm đóng khay sạch sẽ.',
        price: 85000,
        unit: 'kg',
        stock: 8,
        soldCount: 0,
        dailyHarvestQty: 8,
        harvestDate: today,
        harvestBatch: 'Đợt sáng nay (06:30)',
        imageUrl: FARM_ASSETS.kingOyster,
        category: 'Nấm Đùi Gà',
        sellerId: user.uid,
        sellerName: 'Trại Nấm Sò',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      {
        name: 'Bịch Phôi Nấm Sò Tự Trồng Tại Nhà',
        description:
          'Phôi nấm đã ủ tơ trắng 100%, chỉ cần rạch nhẹ và tưới phun sương 2 lần/ngày là cho thu hoạch liên tục 3-4 lứa nấm sạch ngay tại ban công hoặc bếp.',
        price: 25000,
        unit: 'bịch',
        stock: 25,
        soldCount: 0,
        dailyHarvestQty: 25,
        harvestDate: today,
        harvestBatch: 'Phôi tơ khỏe sẵn sàng',
        imageUrl: FARM_ASSETS.growBag,
        category: 'Phôi Nấm Tự Trồng',
        sellerId: user.uid,
        sellerName: 'Trại Nấm Sò',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    ];

    try {
      for (const sample of samples) {
        await addDoc(collection(db, 'products'), sample);
      }
      toast.success('Đã tạo các mẻ nấm sò mẫu cho hôm nay!');
    } catch (error) {
      console.error('Error seeding mushroom data:', error);
      toast.error('Không thể tạo dữ liệu mẫu. Vui lòng kiểm tra quyền chủ trại.');
    } finally {
      setSeeding(false);
    }
  };

  const filteredProducts = useMemo(() => {
    if (selectedCategory === 'Tất cả') return products;
    return products.filter((p) => p.category === selectedCategory);
  }, [products, selectedCategory]);

  const openOrderModal = (product: Product, qty = 1) => {
    setQuickOrderInitialQty(qty);
    setQuickOrderProduct(product);
  };

  const handleConfirmDeleteProduct = async () => {
    if (!pendingDelete?.id) return;
    setDeletingProduct(true);
    try {
      await deleteDoc(doc(db, 'products', pendingDelete.id));
      toast.success(`Đã xóa "${pendingDelete.name}"`);
      if (featuredId === pendingDelete.id) {
        setFeaturedId(null);
      }
      setPendingDelete(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `products/${pendingDelete.id}`);
      toast.error('Không thể xóa mặt hàng. Vui lòng thử lại.');
    } finally {
      setDeletingProduct(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 px-4 text-center">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-800" />
        <p className="text-stone-500 text-sm font-medium">Đang tải bảng bán nấm hôm nay...</p>
      </div>
    );
  }

  const featuredUnit = featuredProduct?.unit || 'kg';
  const featuredRemaining = featuredProduct?.stock ?? 0;
  const featuredDailyTotal = Math.max(featuredProduct?.dailyHarvestQty ?? featuredRemaining, featuredRemaining);
  const featuredSoldCount = featuredProduct?.soldCount ?? 0;
  const featuredRatio =
    featuredDailyTotal > 0 ? Math.min(100, Math.round((featuredRemaining / featuredDailyTotal) * 100)) : 0;
  const featuredOutOfStock = featuredRemaining <= 0;
  const featuredLowStock = featuredRemaining > 0 && featuredRemaining <= 3;
  const quickWeights = [0.5, 1, 2, 5].filter((w) => w <= featuredRemaining);

  const stepFeaturedQty = (delta: number) => {
    const next = Math.round((featuredQty + delta) * 10) / 10;
    if (next < 0.5 || next > featuredRemaining) return;
    setFeaturedQty(next);
  };

  return (
    <div className="space-y-4 sm:space-y-10 py-3 sm:py-8">
      {/* Main Split Buy-Sell Showcase Frame (Left: Mushroom Photo + Intro Text Box, Right: Purchase Box with Big Order Button) */}
      {featuredProduct ? (
        <section
          aria-label="Khung đặt mua nấm chính"
          className="bg-white border border-stone-200/90 rounded-2xl sm:rounded-3xl shadow-[0_2px_16px_rgba(28,25,23,0.04)] overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch w-full min-w-0"
        >
          {/* Left: Mushroom Photo + Description / Intro Text Box */}
          <div className="lg:col-span-7 min-w-0 flex flex-col border-b lg:border-b-0 lg:border-r border-stone-200">
            <div className="relative h-44 sm:h-56 lg:h-auto lg:flex-1 lg:min-h-[300px] bg-stone-100 overflow-hidden">
              {!featuredImgFailed && featuredProduct.imageUrl ? (
                <img
                  src={featuredProduct.imageUrl}
                  alt={featuredProduct.name}
                  onError={() => setFeaturedImgFailed(true)}
                  className="w-full h-full object-cover lg:absolute lg:inset-0"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-4 sm:p-8 text-center bg-gradient-to-br from-stone-100 to-stone-200">
                  <Sprout className="w-8 h-8 sm:w-12 sm:h-12 text-emerald-800/60 mb-1.5 sm:mb-3" />
                  <p className="text-xs sm:text-sm font-semibold text-stone-700">{featuredProduct.name}</p>
                </div>
              )}
            </div>

            {/* Intro & Description Text Box */}
            <div className="px-3.5 py-2 sm:p-6 bg-[#FAF9F6]/70 border-t border-stone-200 space-y-1 sm:space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs sm:text-base font-bold text-stone-900 font-display truncate">
                  {settings.hero.title || 'Giới thiệu từ Trại Nấm Sò'}
                </h2>
                <div className="flex items-center gap-2 shrink-0">
                  {(settings.hero.subtitle || featuredProduct.description) && !editingIntro && (
                    <button
                      type="button"
                      onClick={() => setIntroExpanded((prev) => !prev)}
                      className="sm:hidden text-[11px] font-semibold text-stone-500 hover:text-emerald-800 cursor-pointer"
                    >
                      {introExpanded ? 'Thu gọn' : 'Xem thêm'}
                    </button>
                  )}
                  {isAdmin && !editingIntro && (
                    <button
                      type="button"
                      onClick={() => {
                        setIntroTitleDraft(settings.hero.title || '');
                        setIntroTextDraft(settings.hero.subtitle || '');
                        setEditingIntro(true);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-semibold text-emerald-800 hover:underline shrink-0 cursor-pointer"
                    >
                      <PenLine className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                      <span className="hidden sm:inline">Viết lời giới thiệu</span>
                      <span className="sm:hidden">Sửa</span>
                    </button>
                  )}
                </div>
              </div>

              {editingIntro ? (
                <div className="space-y-3 pt-1">
                  <input
                    type="text"
                    value={introTitleDraft}
                    onChange={(e) => setIntroTitleDraft(e.target.value)}
                    placeholder="Tiêu đề ngắn (VD: Nấm Sò Tươi Thu Hoạch Sáng Nay)"
                    className="w-full h-10 bg-white border border-stone-200 rounded-xl px-3 text-sm font-semibold text-stone-900 outline-none focus:border-emerald-800"
                  />
                  <textarea
                    rows={3}
                    value={introTextDraft}
                    onChange={(e) => setIntroTextDraft(e.target.value)}
                    placeholder="Viết vài lời giới thiệu về mẻ nấm hôm nay, cách trồng sạch hoặc thời gian giao hàng..."
                    className="w-full bg-white border border-stone-200 rounded-xl p-3 text-sm text-stone-700 leading-relaxed outline-none focus:border-emerald-800 resize-y"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingIntro(false)}
                      className="h-9 px-3.5 rounded-lg border border-stone-200 bg-white text-xs font-semibold text-stone-600 hover:text-stone-900 inline-flex items-center gap-1"
                    >
                      <X className="w-3.5 h-3.5" />
                      Hủy
                    </button>
                    <button
                      type="button"
                      disabled={savingIntro}
                      onClick={async () => {
                        setSavingIntro(true);
                        try {
                          await updateSettings({
                            hero: {
                              ...settings.hero,
                              title: introTitleDraft.trim() || settings.hero.title,
                              subtitle: introTextDraft.trim(),
                            },
                          });
                          toast.success('Đã lưu lời giới thiệu trang trại!');
                          setEditingIntro(false);
                        } catch {
                          toast.error('Không thể lưu lời giới thiệu');
                        } finally {
                          setSavingIntro(false);
                        }
                      }}
                      className="h-9 px-4 rounded-lg bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900 inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {savingIntro ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                      Lưu giới thiệu
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-1 sm:space-y-1.5">
                  {settings.hero.subtitle && (
                    <p
                      className={`text-[11px] sm:text-sm text-stone-700 leading-snug sm:leading-relaxed whitespace-pre-wrap ${
                        introExpanded ? '' : 'line-clamp-2 sm:line-clamp-none'
                      }`}
                    >
                      {settings.hero.subtitle}
                    </p>
                  )}
                  {featuredProduct.description && (
                    <p
                      className={`text-[11px] sm:text-sm text-stone-500 leading-snug sm:leading-relaxed whitespace-pre-wrap ${
                        introExpanded ? 'block' : 'hidden sm:block'
                      }`}
                    >
                      {featuredProduct.description}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right: Purchase Panel */}
          <div className="lg:col-span-5 min-w-0 p-3.5 sm:p-8 flex flex-col justify-between gap-2.5 sm:gap-6 bg-white">
            <div className="min-w-0 space-y-2.5 sm:space-y-4">
              {/* Variety selector tabs: true horizontal swipe strip on mobile, wrapped on desktop */}
              {products.length > 1 && (
                <div className="relative -mx-3.5 sm:mx-0">
                  <div className="flex flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap items-center gap-1.5 px-3.5 sm:px-0 pr-8 sm:pr-0 pb-0.5 touch-pan-x overscroll-x-contain">
                    {products.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={(e) => {
                          setFeaturedId(p.id || null);
                          e.currentTarget.scrollIntoView({
                            behavior: 'smooth',
                            inline: 'center',
                            block: 'nearest',
                          });
                        }}
                        className={`px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          featuredProduct.id === p.id
                            ? 'bg-emerald-800 text-white'
                            : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                        }`}
                      >
                        {p.category || p.name}
                      </button>
                    ))}
                  </div>
                  <div
                    aria-hidden="true"
                    className="sm:hidden pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-white to-transparent"
                  />
                </div>
              )}

              <div className="space-y-1 sm:space-y-2">
                <p className="text-[11px] sm:text-xs text-stone-500 truncate">
                  {featuredProduct.category} · {featuredProduct.harvestBatch || 'Thu hoạch hôm nay'}
                </p>
                <div className="flex items-baseline justify-between gap-2 sm:block sm:space-y-2">
                  <h1 className="text-base sm:text-3xl font-bold text-stone-900 leading-tight text-balance font-display">
                    {featuredProduct.name}
                  </h1>
                  <p className="text-base sm:text-3xl font-bold text-stone-900 font-mono tabular-nums shrink-0">
                    {formatCurrency(featuredProduct.price)}
                    <span className="text-[11px] sm:text-sm font-normal text-stone-500">/{featuredUnit}</span>
                  </p>
                </div>
              </div>

              {/* Remaining Quantity & Purchase Count */}
              <div className="py-2 sm:py-4 border-y border-stone-100 space-y-1.5 sm:space-y-2.5">
                <div className="flex items-center justify-between text-xs sm:text-sm gap-2">
                  <span
                    className={`font-bold font-mono tabular-nums ${
                      featuredOutOfStock
                        ? 'text-red-700'
                        : featuredLowStock
                        ? 'text-amber-700'
                        : 'text-emerald-800'
                    }`}
                  >
                    {featuredOutOfStock
                      ? 'Hết hàng hôm nay'
                      : `Còn ${formatKg(featuredRemaining)} / ${formatKg(featuredDailyTotal)} ${featuredUnit}`}
                  </span>
                  <span className="text-stone-600 font-semibold font-mono tabular-nums shrink-0">
                    {featuredSoldCount} lượt đã mua
                  </span>
                </div>

                <div className="w-full h-1.5 sm:h-2 bg-stone-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      featuredOutOfStock
                        ? 'bg-red-500'
                        : featuredLowStock
                        ? 'bg-amber-500'
                        : 'bg-emerald-700'
                    }`}
                    style={{ width: `${featuredRatio}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Weight Choice + 1 Big Order Button */}
            <div className="min-w-0 space-y-2.5 sm:space-y-4">
              {!featuredOutOfStock && (
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0 touch-pan-x overscroll-x-contain">
                    {quickWeights.map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setFeaturedQty(w)}
                        className={`px-2.5 py-1.5 sm:px-3 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-mono font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          featuredQty === w
                            ? 'bg-stone-900 text-white border-stone-900'
                            : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400'
                        }`}
                      >
                        {w} {featuredUnit}
                      </button>
                    ))}
                  </div>

                  <div className="inline-flex items-center gap-1 sm:gap-2 bg-stone-100 p-0.5 sm:p-1 rounded-lg shrink-0">
                    <button
                      type="button"
                      onClick={() => stepFeaturedQty(-0.5)}
                      disabled={featuredQty <= 0.5}
                      className="w-7 h-7 sm:w-8 sm:h-8 bg-white rounded-md flex items-center justify-center text-stone-700 disabled:opacity-40 cursor-pointer"
                      aria-label="Giảm số lượng"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-12 sm:w-16 text-center font-mono text-xs sm:text-sm font-bold text-stone-900 tabular-nums">
                      {formatKg(featuredQty)} {featuredUnit}
                    </span>
                    <button
                      type="button"
                      onClick={() => stepFeaturedQty(0.5)}
                      disabled={featuredQty >= featuredRemaining}
                      className="w-7 h-7 sm:w-8 sm:h-8 bg-white rounded-md flex items-center justify-center text-stone-700 disabled:opacity-40 cursor-pointer"
                      aria-label="Tăng số lượng"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={featuredOutOfStock}
                onClick={() => openOrderModal(featuredProduct, featuredQty)}
                className="w-full h-11 sm:h-14 px-4 sm:px-6 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xl text-sm sm:text-base font-bold flex items-center justify-center gap-2 transition-colors disabled:bg-stone-200 disabled:text-stone-500 cursor-pointer whitespace-nowrap"
              >
                <ShoppingBag className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                <span>
                  {featuredOutOfStock
                    ? 'Hết hàng hôm nay'
                    : `Đặt hàng ngay · ${formatCurrency(featuredProduct.price * featuredQty)}`}
                </span>
              </button>

              <div className="flex items-center justify-between gap-3 text-[11px] sm:text-xs">
                <Link
                  to={`/product/${featuredProduct.id}`}
                  className="text-stone-500 hover:text-emerald-800 font-medium inline-flex items-center gap-1 transition-colors"
                >
                  <span>Xem chi tiết mẻ nấm</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>

                {isAdmin && (
                  <div className="flex items-center gap-3 shrink-0">
                    <Link
                      to="/admin?tab=products"
                      className="text-emerald-800 hover:underline font-semibold inline-flex items-center gap-1"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>Quản lý mặt hàng</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => setPendingDelete(featuredProduct)}
                      className="text-red-700 hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Xóa mục này</span>
                      <span className="sm:hidden">Xóa</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      ) : (
        <div className="text-center py-14 px-6 bg-white rounded-2xl border border-dashed border-stone-300 space-y-4">
          <Sprout className="w-10 h-10 text-emerald-800/40 mx-auto" />
          <div className="space-y-1">
            <p className="text-base font-semibold text-stone-900">
              Chưa có mẻ nấm nào được đăng cho hôm nay
            </p>
            <p className="text-sm text-stone-500">
              Chủ trại có thể đăng số cân thu hoạch hôm nay hoặc khởi tạo danh sách nấm mẫu.
            </p>
          </div>
          <button
            type="button"
            onClick={seedMushroomFarmData}
            disabled={seeding}
            className="inline-flex items-center gap-2 bg-emerald-800 text-white px-5 py-2.5 rounded-lg text-sm font-semibold hover:bg-emerald-900 transition-colors disabled:opacity-50"
          >
            {seeding && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Tạo mẻ nấm sò mẫu hôm nay</span>
          </button>
        </div>
      )}

      {/* Facebook-style comments & replies directly below image & description */}
      {featuredProduct?.id && (
        <ProductComments
          productId={featuredProduct.id}
          productName={featuredProduct.name}
        />
      )}

      {/* Remaining varieties grid (when farm offers multiple products) */}
      {products.length > 1 && (
        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-stone-200 pt-8">
            <h2 className="text-xl sm:text-2xl font-semibold text-stone-900 font-display">
              Các loại nấm khác đang mở bán
            </h2>
            <div className="w-full sm:w-72">
              <SearchBar variant="compact" products={products} placeholder="Tìm nhanh loại nấm..." />
            </div>
          </div>

          <div className="relative -mx-3 sm:mx-0">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar px-3 sm:px-0 pr-8 sm:pr-0 pb-1 touch-pan-x overscroll-x-contain">
              {['Tất cả', ...MUSHROOM_CATEGORIES].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={(e) => {
                    setSelectedCategory(cat);
                    e.currentTarget.scrollIntoView({
                      behavior: 'smooth',
                      inline: 'center',
                      block: 'nearest',
                    });
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-emerald-800 text-white'
                      : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div
              aria-hidden="true"
              className="sm:hidden pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-[#FAF9F6] to-transparent"
            />
          </div>

          {filteredProducts.length === 0 ? (
            <div className="text-center py-10 bg-white rounded-2xl border border-stone-200 space-y-3">
              <p className="text-sm text-stone-600">
                Không có sản phẩm nào trong mục &quot;{selectedCategory}&quot;.
              </p>
              <button
                type="button"
                onClick={() => setSelectedCategory('Tất cả')}
                className="px-4 py-2 bg-stone-900 text-white rounded-lg text-xs font-semibold"
              >
                Xem tất cả
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6">
              {filteredProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  onQuickOrder={(p) => openOrderModal(p, 1)}
                  isAdmin={isAdmin}
                  onDeleteProduct={isAdmin ? (p) => setPendingDelete(p) : undefined}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Quick Order Modal */}
      <QuickOrderModal
        product={quickOrderProduct}
        initialQty={quickOrderInitialQty}
        onClose={() => setQuickOrderProduct(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        loading={deletingProduct}
        title={`Xóa "${pendingDelete?.name || 'mặt hàng này'}"?`}
        description="Mặt hàng này sẽ bị xóa vĩnh viễn khỏi trang bán. Các đơn hàng khách đã đặt trước đó vẫn được giữ nguyên."
        confirmLabel="Xóa mặt hàng"
        onConfirm={handleConfirmDeleteProduct}
        onCancel={() => {
          if (!deletingProduct) setPendingDelete(null);
        }}
      />
    </div>
  );
};
