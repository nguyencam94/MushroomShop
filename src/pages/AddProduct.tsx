import React, { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../components/AuthProvider';
import {
  FARM_ASSETS,
  MUSHROOM_CATEGORIES,
  MUSHROOM_PRESET_IMAGES,
  getTodayDateString,
} from '../lib/farmAssets';
import { Loader2, ArrowLeft, Sprout } from 'lucide-react';
import toast from 'react-hot-toast';

const HARVEST_BATCHES = [
  'Đợt sáng sớm (05:30)',
  'Đợt sáng nay (06:30)',
  'Đợt trưa (11:00)',
  'Đợt chiều (14:00)',
];

const UNITS = ['kg', 'bịch', 'combo'];

export const AddProduct: React.FC = () => {
  const { user, profile, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    price: '55000',
    unit: 'kg',
    imageUrl: FARM_ASSETS.whiteOyster,
    category: MUSHROOM_CATEGORIES[0],
    dailyHarvestQty: '15',
    harvestBatch: HARVEST_BATCHES[0],
  });

  const isAdmin = profile?.role === 'admin' || user?.email === 'nguyencam94@gmail.com';

  useEffect(() => {
    if (!authLoading && (!user || !isAdmin)) {
      navigate('/');
    }
  }, [authLoading, user, isAdmin, navigate]);

  if (authLoading || !user || !isAdmin) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-700" />
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.description.trim() || !formData.price || !formData.imageUrl.trim()) {
      toast.error('Vui lòng điền đầy đủ thông tin mẻ nấm');
      return;
    }

    const qty = Math.max(0, Number(formData.dailyHarvestQty) || 0);
    setLoading(true);
    try {
      await addDoc(collection(db, 'products'), {
        name: formData.name.trim(),
        description: formData.description.trim(),
        price: Math.max(0, Number(formData.price) || 0),
        unit: formData.unit,
        imageUrl: formData.imageUrl.trim(),
        category: formData.category,
        stock: qty,
        soldCount: 0,
        dailyHarvestQty: qty,
        harvestDate: getTodayDateString(),
        harvestBatch: formData.harvestBatch,
        sellerId: user.uid,
        sellerName: 'Trại Nấm Sò',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      toast.success('Đã đăng mẻ nấm mới thành công!');
      navigate('/admin');
    } catch (error) {
      console.error('Error adding product:', error);
      toast.error('Có lỗi xảy ra khi đăng mẻ nấm');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto py-8 sm:py-12">
      <div className="mb-6">
        <Link
          to="/admin"
          className="inline-flex items-center gap-2 text-sm font-bold text-stone-600 hover:text-stone-900"
        >
          <ArrowLeft className="w-4 h-4" />
          Quay lại bảng điều hành
        </Link>
      </div>

      <header className="mb-8 space-y-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-emerald-800">
          <Sprout className="w-4 h-4" />
          <span>Mẻ thu hoạch ngày {getTodayDateString()}</span>
        </div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-stone-900 tracking-tight">
          Đăng mẻ nấm sò mới
        </h1>
        <p className="text-sm text-stone-500">
          Nhập số cân thu hoạch hôm nay (ví dụ 10 kg, 15 kg) để khách hàng đặt mua trực tiếp.
        </p>
      </header>

      <form
        onSubmit={handleSubmit}
        className="space-y-6 bg-white p-6 sm:p-10 rounded-3xl border border-stone-200"
      >
        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-stone-500">
            Tên loại nấm
          </label>
          <input
            type="text"
            placeholder="Ví dụ: Nấm Sò Trắng Tươi (Hái sáng)"
            className="w-full h-12 bg-stone-50 border border-stone-200 rounded-xl px-4 text-sm font-semibold outline-none focus:border-emerald-700"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-stone-500">
              Giá bán (VNĐ)
            </label>
            <input
              type="number"
              placeholder="55000"
              className="w-full h-12 bg-stone-50 border border-stone-200 rounded-xl px-4 font-mono tabular-nums text-sm font-bold outline-none focus:border-emerald-700"
              value={formData.price}
              onChange={(e) => setFormData({ ...formData, price: e.target.value })}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-stone-500">
              Đơn vị tính
            </label>
            <select
              className="w-full h-12 bg-stone-50 border border-stone-200 rounded-xl px-4 text-sm font-bold outline-none focus:border-emerald-700"
              value={formData.unit}
              onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
            >
              {UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-stone-500">
              Sản lượng hôm nay
            </label>
            <div className="relative">
              <input
                type="number"
                step="0.5"
                min="0"
                placeholder="15"
                className="w-full h-12 bg-stone-50 border border-stone-200 rounded-xl px-4 pr-12 font-mono tabular-nums text-sm font-bold outline-none focus:border-emerald-700"
                value={formData.dailyHarvestQty}
                onChange={(e) => setFormData({ ...formData, dailyHarvestQty: e.target.value })}
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-stone-500">
                {formData.unit}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-stone-500 font-medium">Chọn nhanh số lượng:</span>
          {[10, 15, 20, 30].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setFormData({ ...formData, dailyHarvestQty: String(preset) })}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono tabular-nums font-bold border transition-colors ${
                formData.dailyHarvestQty === String(preset)
                  ? 'bg-emerald-800 text-white border-emerald-800'
                  : 'bg-stone-50 text-stone-700 border-stone-200 hover:border-emerald-700'
              }`}
            >
              {preset} {formData.unit}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-stone-500">
              Phân loại nấm
            </label>
            <select
              className="w-full h-12 bg-stone-50 border border-stone-200 rounded-xl px-4 text-sm font-semibold outline-none focus:border-emerald-700"
              value={formData.category}
              onChange={(e) => setFormData({ ...formData, category: e.target.value })}
            >
              {MUSHROOM_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-stone-500">
              Đợt thu hoạch
            </label>
            <select
              className="w-full h-12 bg-stone-50 border border-stone-200 rounded-xl px-4 text-sm font-semibold outline-none focus:border-emerald-700"
              value={formData.harvestBatch}
              onChange={(e) => setFormData({ ...formData, harvestBatch: e.target.value })}
            >
              {HARVEST_BATCHES.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-2.5">
          <label className="text-xs font-bold uppercase tracking-wider text-stone-500 block">
            Chọn ảnh có sẵn của trại hoặc nhập link ảnh
          </label>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
            {MUSHROOM_PRESET_IMAGES.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setFormData({ ...formData, imageUrl: preset.url })}
                className={`rounded-xl overflow-hidden border-2 aspect-[4/3] transition-all ${
                  formData.imageUrl === preset.url
                    ? 'border-emerald-700 ring-2 ring-emerald-700/20'
                    : 'border-stone-200 opacity-80 hover:opacity-100'
                }`}
                title={preset.label}
              >
                <img src={preset.url} alt={preset.label} className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
          <input
            type="text"
            placeholder="Hoặc dán đường dẫn ảnh..."
            className="w-full h-11 bg-stone-50 border border-stone-200 rounded-xl px-4 text-xs font-medium outline-none focus:border-emerald-700"
            value={formData.imageUrl}
            onChange={(e) => setFormData({ ...formData, imageUrl: e.target.value })}
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-stone-500">
            Mô tả độ tươi, cách sơ chế & chế biến
          </label>
          <textarea
            placeholder="Ví dụ: Nấm sò trắng hái lúc 5h sáng, cánh dày giòn ngọt, không thuốc kích thích..."
            rows={4}
            className="w-full bg-stone-50 border border-stone-200 rounded-xl p-4 text-sm outline-none focus:border-emerald-700 resize-none"
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full h-12 bg-emerald-800 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 hover:bg-emerald-900 transition-colors disabled:opacity-50"
        >
          {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Đăng mẻ nấm lên trang bán'}
        </button>
      </form>
    </div>
  );
};
