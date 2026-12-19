import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { doc, getDoc, deleteDoc, collection, addDoc, serverTimestamp, query, where, getDocs, updateDoc, increment, orderBy } from 'firebase/firestore';
import { db, Product, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../components/AuthProvider';
import { formatCurrency } from '../lib/utils';
import { formatKg } from '../lib/farmAssets';
import { addToGuestCart } from '../lib/guestStore';
import { QuickOrderModal } from '../components/QuickOrderModal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ProductComments } from '../components/ProductComments';
import { ShoppingCart, ArrowLeft, Loader2, ShieldCheck, Truck, Plus, Minus, Star, Sprout, MessageSquare, Trash2, SlidersHorizontal } from 'lucide-react';
import toast from 'react-hot-toast';

interface Review {
  id: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  createdAt: any;
}

export const ProductDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const isAdmin = profile?.role === 'admin' || user?.email === 'nguyencam94@gmail.com';
  const [product, setProduct] = useState<Product | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [addingToCart, setAddingToCart] = useState(false);
  const [quantity, setQuantity] = useState<number>(1);
  const [activeTab, setActiveTab] = useState<'description' | 'reviews' | 'farm'>('description');
  const [newRating, setNewRating] = useState(0);
  const [newComment, setNewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [showQuickOrder, setShowQuickOrder] = useState(false);
  const [showFloatingBar, setShowFloatingBar] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletingProduct, setDeletingProduct] = useState(false);

  const isSignedIn = () => !!user;

  useEffect(() => {
    const handleScroll = () => {
      setShowFloatingBar(window.scrollY > 520);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const fetchProductAndData = async () => {
      if (!id) return;
      try {
        const docRef = doc(db, 'products', id);
        const docSnap = await getDoc(docRef);

        if (docSnap.exists()) {
          const productData = { id: docSnap.id, ...docSnap.data() } as Product;
          setProduct(productData);
          if ((productData.stock ?? 0) > 0 && (productData.stock ?? 0) < 1) {
            setQuantity(productData.stock ?? 0.5);
          }

          const reviewsRef = collection(db, 'products', id, 'reviews');
          const reviewsQuery = query(reviewsRef, orderBy('createdAt', 'desc'));
          const reviewsSnap = await getDocs(reviewsQuery);
          const reviewsData: Review[] = [];
          reviewsSnap.forEach((d) => reviewsData.push({ id: d.id, ...d.data() } as Review));
          setReviews(reviewsData);
        }
      } catch (error) {
        console.error('Error fetching product details:', error);
        toast.error('Không thể tải thông tin sản phẩm');
      } finally {
        setLoading(false);
      }
    };
    fetchProductAndData();
  }, [id]);

  const submitReview = async () => {
    if (!user || !id || !newRating || !newComment.trim()) return;
    setSubmittingReview(true);
    try {
      const reviewData = {
        userId: user.uid,
        userName: user.displayName || 'Khách hàng',
        rating: newRating,
        comment: newComment.trim(),
        createdAt: serverTimestamp(),
      };
      await addDoc(collection(db, 'products', id, 'reviews'), reviewData);
      setReviews([{ id: Date.now().toString(), ...reviewData, createdAt: { toDate: () => new Date() } } as Review, ...reviews]);
      setNewRating(0);
      setNewComment('');
      toast.success('Cảm ơn bạn đã đánh giá!');
    } catch (error) {
      console.error('Review submission failed:', error);
      toast.error('Không thể gửi đánh giá');
    } finally {
      setSubmittingReview(false);
    }
  };

  const addToCart = async () => {
    if (!product || !id) return;
    const stock = product.stock ?? 0;
    if (stock <= 0 || quantity > stock) {
      toast.error('Số lượng vượt quá sản lượng còn lại trong ngày');
      return;
    }

    if (!user) {
      addToGuestCart({
        productId: id,
        productName: product.name,
        price: product.price,
        unit: product.unit || 'kg',
        imageUrl: product.imageUrl,
        quantity,
        sellerId: product.sellerId || 'admin',
      });
      toast.success(`Đã thêm ${formatKg(quantity)} ${product.unit || 'kg'} vào giỏ hàng!`);
      return;
    }

    setAddingToCart(true);
    try {
      const cartRef = collection(db, 'users', user.uid, 'cart');
      const q = query(cartRef, where('productId', '==', id));
      const querySnapshot = await getDocs(q);

      if (!querySnapshot.empty) {
        const itemDoc = querySnapshot.docs[0];
        await updateDoc(itemDoc.ref, {
          quantity: increment(quantity),
        });
      } else {
        await addDoc(cartRef, {
          productId: id,
          productName: product.name,
          price: product.price,
          unit: product.unit || 'kg',
          imageUrl: product.imageUrl,
          quantity: quantity,
          sellerId: product.sellerId,
          addedAt: serverTimestamp(),
        });
      }
      toast.success(`Đã thêm ${formatKg(quantity)} ${product.unit || 'kg'} vào giỏ hàng!`);
    } catch (error) {
      console.error('Error adding to cart:', error);
      toast.error('Có lỗi xảy ra');
    } finally {
      setAddingToCart(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-800" />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="text-center py-20 bg-white border border-stone-200 rounded-2xl mt-10">
        <h2 className="text-2xl font-bold text-stone-900">Không tìm thấy sản phẩm</h2>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="mt-4 text-emerald-800 hover:underline font-medium inline-flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" /> Quay lại danh sách nấm hôm nay
        </button>
      </div>
    );
  }

  const unit = product.unit || 'kg';
  const remaining = product.stock ?? 0;
  const dailyTotal = Math.max(product.dailyHarvestQty ?? remaining, remaining);
  const isOutOfStock = remaining <= 0;
  const quickWeights = [0.5, 1, 2, 5].filter((w) => w <= remaining);

  const stepQty = (delta: number) => {
    const next = Math.round((quantity + delta) * 10) / 10;
    if (next < 0.5 || next > remaining) return;
    setQuantity(next);
  };

  const handleConfirmDelete = async () => {
    if (!id) return;
    setDeletingProduct(true);
    try {
      await deleteDoc(doc(db, 'products', id));
      toast.success(`Đã xóa "${product.name}"`);
      setShowDeleteConfirm(false);
      navigate('/');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `products/${id}`);
      toast.error('Không thể xóa mặt hàng. Vui lòng thử lại.');
    } finally {
      setDeletingProduct(false);
    }
  };

  return (
    <div className="py-6 sm:py-10 space-y-12">
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-2 text-stone-500 hover:text-stone-900 transition-colors font-medium text-sm cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Quay lại
        </button>

        {isAdmin && (
          <div className="flex items-center gap-3 text-xs sm:text-sm">
            <Link
              to="/admin?tab=products"
              className="inline-flex items-center gap-1.5 font-semibold text-emerald-800 hover:underline"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>Quản lý mặt hàng</span>
            </Link>
            <button
              type="button"
              onClick={() => setShowDeleteConfirm(true)}
              className="inline-flex items-center gap-1.5 font-semibold text-red-700 hover:underline cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Xóa mặt hàng</span>
            </button>
          </div>
        )}
      </div>

      {/* Contiguous Purchase Module */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-14 items-stretch">
        <div className="relative aspect-[4/3] lg:aspect-auto lg:min-h-[420px] bg-stone-100 rounded-2xl overflow-hidden border border-stone-200">
          {!imgFailed && product.imageUrl ? (
            <img
              src={product.imageUrl}
              alt={product.name}
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center">
              <Sprout className="w-12 h-12 text-emerald-800/50 mb-3" />
              <p className="text-sm font-medium text-stone-600">{product.name}</p>
            </div>
          )}
        </div>

        <div className="flex flex-col justify-between bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="space-y-4">
            <p className="text-xs font-medium text-stone-500">
              {product.category} · {product.harvestBatch || 'Thu hoạch sáng nay'}
              {product.harvestDate ? ` · ${product.harvestDate}` : ''}
            </p>

            <h1 className="text-2xl sm:text-4xl font-semibold text-stone-900 tracking-tight leading-tight text-balance font-display">
              {product.name}
            </h1>

            <div className="flex flex-wrap items-baseline justify-between gap-4 pb-4 border-b border-stone-100">
              <p className="text-2xl sm:text-3xl font-bold text-stone-900 font-mono tabular-nums">
                {formatCurrency(product.price)}
                <span className="text-sm font-normal text-stone-500"> / {unit}</span>
              </p>

              <div className="text-right space-y-0.5">
                <p
                  className={`text-sm font-mono font-semibold tabular-nums ${
                    isOutOfStock ? 'text-red-700' : remaining <= 3 ? 'text-amber-700' : 'text-emerald-800'
                  }`}
                >
                  {isOutOfStock
                    ? 'Hết hàng hôm nay'
                    : `Còn ${formatKg(remaining)} / ${formatKg(dailyTotal)} ${unit}`}
                </p>
                <p className="text-xs text-stone-500 font-mono tabular-nums">
                  {product.soldCount ?? 0} lượt đã mua
                </p>
              </div>
            </div>

            <p className="text-stone-600 text-sm sm:text-base leading-relaxed whitespace-pre-wrap">
              {product.description}
            </p>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="p-3 bg-[#FAF9F6] rounded-xl flex items-center gap-3 border border-stone-200/80">
                <Truck className="w-4 h-4 text-emerald-800 shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-stone-900">Giao tươi trong ngày</p>
                  <p className="text-xs text-stone-500">Ca sáng & chiều</p>
                </div>
              </div>
              <div className="p-3 bg-[#FAF9F6] rounded-xl flex items-center gap-3 border border-stone-200/80">
                <ShieldCheck className="w-4 h-4 text-emerald-800 shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-stone-900">100% không hóa chất</p>
                  <p className="text-xs text-stone-500">Hái tại nhà trại</p>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-4 pt-4 border-t border-stone-100">
            {/* Weight Selection */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-stone-600 block">Chọn số lượng ({unit})</span>
                <div className="flex flex-wrap items-center gap-2">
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
                  <div className="inline-flex items-center gap-1.5 bg-stone-100 p-1 rounded-lg">
                    <button
                      type="button"
                      onClick={() => stepQty(-0.5)}
                      disabled={quantity <= 0.5 || isOutOfStock}
                      className="w-7 h-7 bg-white rounded-md flex items-center justify-center text-stone-700 disabled:opacity-40"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-12 text-center font-mono text-xs font-bold text-stone-900 tabular-nums">
                      {formatKg(quantity)} {unit}
                    </span>
                    <button
                      type="button"
                      onClick={() => stepQty(0.5)}
                      disabled={quantity >= remaining || isOutOfStock}
                      className="w-7 h-7 bg-white rounded-md flex items-center justify-center text-stone-700 disabled:opacity-40"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="text-right">
                <p className="text-xs text-stone-500">Tạm tính</p>
                <p className="text-xl font-bold text-emerald-800 font-mono tabular-nums">
                  {formatCurrency(product.price * quantity)}
                </p>
              </div>
            </div>

            {/* Primary & Secondary CTAs */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={addToCart}
                disabled={addingToCart || isOutOfStock}
                className="px-4 h-12 bg-stone-100 hover:bg-stone-200 text-stone-900 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {addingToCart ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShoppingCart className="w-4 h-4" />}
                <span>Thêm giỏ</span>
              </button>

              <button
                type="button"
                onClick={() => setShowQuickOrder(true)}
                disabled={isOutOfStock}
                className="flex-grow h-12 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xl font-semibold text-sm flex items-center justify-center transition-colors disabled:bg-stone-300 whitespace-nowrap"
              >
                {isOutOfStock ? 'Hết mẻ hôm nay' : `Đặt hàng ngay (${formatKg(quantity)} ${unit})`}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Facebook-style comments & replies directly below image & description */}
      {product.id && (
        <ProductComments
          productId={product.id}
          productName={product.name}
        />
      )}

      {/* Compact Mobile Sticky Bar (<= 15% viewport height) */}
      {showFloatingBar && !isOutOfStock && (
        <div className="fixed bottom-0 left-0 right-0 z-40 sm:hidden bg-white/95 backdrop-blur-md border-t border-stone-200 px-4 py-3 pb-safe flex items-center justify-between gap-3 shadow-[0_-4px_20px_rgba(28,25,23,0.06)]">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-stone-900 truncate">{product.name}</p>
            <p className="text-sm font-bold text-emerald-800 font-mono tabular-nums">
              {formatCurrency(product.price * quantity)} · {formatKg(quantity)} {unit}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowQuickOrder(true)}
            className="px-4 py-2.5 bg-emerald-800 text-white rounded-lg text-xs font-semibold whitespace-nowrap shrink-0"
          >
            Đặt ngay
          </button>
        </div>
      )}

      {/* Information Tabs */}
      <div className="border-t border-stone-200 pt-8 space-y-6">
        <div className="flex items-center gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('description')}
            className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
              activeTab === 'description' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            Mô tả & Bảo quản
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('reviews')}
            className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
              activeTab === 'reviews' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            Đánh giá ({reviews.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('farm')}
            className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
              activeTab === 'farm' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            Thông tin nhà trại
          </button>
        </div>

        <div className="max-w-3xl">
          {activeTab === 'description' && (
            <div className="bg-white p-6 sm:p-8 rounded-2xl border border-stone-200 space-y-4 text-sm sm:text-base text-stone-700 leading-relaxed">
              <p className="whitespace-pre-wrap">{product.description}</p>
              <div className="pt-4 border-t border-stone-100 space-y-1.5 text-sm">
                <p className="font-semibold text-stone-900">Hướng dẫn bảo quản nấm tươi:</p>
                <p className="text-stone-600">
                  Không rửa nước trước khi cất. Để nấm trong túi giấy hoặc hộp thoáng khí ở ngăn mát tủ lạnh (2–5°C), sử dụng ngon nhất trong 3–5 ngày kể từ khi thu hoạch.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'reviews' && (
            <div className="space-y-6">
              {isSignedIn() && (
                <div className="bg-white p-6 rounded-2xl border border-stone-200 space-y-4">
                  <h4 className="text-base font-semibold text-stone-900">Gửi đánh giá của bạn</h4>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        type="button"
                        key={star}
                        onClick={() => setNewRating(star)}
                        className={`p-1 ${newRating >= star ? 'text-amber-500' : 'text-stone-300'}`}
                      >
                        <Star className={`w-6 h-6 ${newRating >= star ? 'fill-current' : ''}`} />
                      </button>
                    ))}
                  </div>
                  <textarea
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    placeholder="Nấm có giòn ngọt không? Bạn chế biến món gì?"
                    className="w-full h-24 bg-stone-50 border border-stone-200 rounded-xl p-3 text-sm outline-none focus:border-emerald-800"
                  />
                  <button
                    type="button"
                    onClick={submitReview}
                    disabled={submittingReview || !newRating || !newComment.trim()}
                    className="px-5 py-2.5 bg-emerald-800 text-white rounded-lg text-sm font-semibold hover:bg-emerald-900 disabled:bg-stone-300"
                  >
                    {submittingReview ? 'Đang gửi...' : 'Gửi đánh giá'}
                  </button>
                </div>
              )}

              {reviews.length === 0 ? (
                <div className="text-center py-12 bg-white border border-dashed border-stone-200 rounded-2xl">
                  <MessageSquare className="w-8 h-8 text-stone-300 mx-auto mb-2" />
                  <p className="text-sm text-stone-500">Chưa có đánh giá nào cho mẻ nấm này.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {reviews.map((review) => (
                    <div key={review.id} className="bg-white p-5 rounded-2xl border border-stone-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <span className="font-semibold text-sm text-stone-900">{review.userName}</span>
                          <div className="flex items-center gap-0.5 text-amber-500">
                            {Array.from({ length: 5 }).map((_, i) => (
                              <Star key={i} className={`w-3.5 h-3.5 ${i < review.rating ? 'fill-current' : 'text-stone-200'}`} />
                            ))}
                          </div>
                        </div>
                        <span className="text-xs text-stone-400">
                          {review.createdAt?.toDate ? review.createdAt.toDate().toLocaleDateString('vi-VN') : ''}
                        </span>
                      </div>
                      <p className="text-sm text-stone-600">{review.comment}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'farm' && (
            <div className="bg-white p-6 sm:p-8 rounded-2xl border border-stone-200 space-y-3">
              <div className="flex items-center gap-3">
                <Sprout className="w-6 h-6 text-emerald-800" />
                <h3 className="text-lg font-semibold text-stone-900">{product.sellerName || 'Trại Nấm Sò'}</h3>
              </div>
              <p className="text-sm text-stone-600 leading-relaxed">
                Trang trại chuyên nuôi trồng các dòng nấm sò hữu cơ thu hoạch mỗi sáng. Mỗi mẻ nấm đều được cân và cập nhật số lượng thực tế theo ngày để đảm bảo khách hàng luôn nhận được nấm tươi mới nhất.
              </p>
            </div>
          )}
        </div>
      </div>

      <QuickOrderModal
        product={showQuickOrder ? product : null}
        initialQty={quantity}
        onClose={() => setShowQuickOrder(false)}
      />

      <ConfirmDialog
        open={showDeleteConfirm}
        loading={deletingProduct}
        title={`Xóa "${product.name}"?`}
        description="Mặt hàng này sẽ bị xóa vĩnh viễn khỏi trang bán. Các đơn hàng khách đã đặt trước đó vẫn được giữ nguyên."
        confirmLabel="Xóa mặt hàng"
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!deletingProduct) setShowDeleteConfirm(false);
        }}
      />
    </div>
  );
};
