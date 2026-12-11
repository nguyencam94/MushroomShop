import React, { useState, useEffect } from 'react';
import { useSettings } from '../components/SettingsProvider';
import { FARM_ASSETS } from '../lib/farmAssets';
import { Save, Layout, Globe, Phone, Mail, Image as ImageIcon, CheckCircle2, AlertCircle, Loader2, ArrowLeft } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';

export const AdminSettings: React.FC = () => {
  const { settings, updateSettings, isAdmin, loading } = useSettings();
  const navigate = useNavigate();
  const [formData, setFormData] = useState(settings);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setFormData(settings);
  }, [settings]);

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-700" />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-4">
        <AlertCircle className="w-12 h-12 text-red-500 mb-3" />
        <h1 className="font-display text-2xl font-bold mb-2">Truy cập bị từ chối</h1>
        <p className="text-stone-500 text-center text-sm mb-6">Bạn không có quyền quản trị để truy cập trang này.</p>
        <button
          onClick={() => navigate('/')}
          className="h-11 px-6 bg-emerald-800 text-white rounded-xl font-bold text-sm"
        >
          Về trang chủ
        </button>
      </div>
    );
  }

  const handleSave = async () => {
    try {
      setSaving(true);
      await updateSettings(formData);
      toast.success('Đã cập nhật thông tin trang trại');
    } catch (error) {
      console.error(error);
      toast.error('Lỗi khi cập nhật thông tin');
    } finally {
      setSaving(false);
    }
  };

  const updateSection = (section: keyof typeof settings, field: string, value: string) => {
    setFormData((prev) => ({
      ...prev,
      [section]: {
        ...(prev[section] as any),
        [field]: value,
      },
    }));
  };

  return (
    <div className="py-8 sm:py-10 max-w-4xl mx-auto space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-200 pb-6">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate(-1)}
            className="p-2.5 bg-white border border-stone-200 rounded-xl text-stone-600 hover:text-emerald-800 transition-colors"
            aria-label="Quay lại"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-stone-900">
              Cài đặt thông tin trại nấm
            </h1>
            <p className="text-stone-500 text-sm mt-0.5">
              Tùy chỉnh tên trang trại, ảnh bìa trang chủ và thông tin liên hệ.
            </p>
          </div>
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          className="h-11 px-6 bg-emerald-800 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 hover:bg-emerald-900 transition-colors disabled:opacity-50"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Lưu thay đổi
        </button>
      </div>

      <div className="space-y-6">
        {/* Header Settings */}
        <section className="bg-white rounded-2xl p-6 sm:p-8 border border-stone-200 space-y-5">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-stone-100 rounded-xl text-stone-700">
              <Layout className="w-5 h-5" />
            </div>
            <h2 className="font-display text-xl font-bold text-stone-900">Thương hiệu & Đầu trang</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase text-stone-500 tracking-wider">
                Tên trang trại
              </label>
              <input
                type="text"
                value={formData.header.title}
                onChange={(e) => updateSection('header', 'title', e.target.value)}
                className="w-full h-11 bg-stone-50 border border-stone-200 rounded-xl px-4 text-sm font-semibold outline-none focus:border-emerald-700"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase text-stone-500 tracking-wider">
                Logo URL (tùy chọn)
              </label>
              <input
                type="text"
                value={formData.header.logoUrl}
                onChange={(e) => updateSection('header', 'logoUrl', e.target.value)}
                placeholder="Để trống để dùng biểu tượng nấm mặc định"
                className="w-full h-11 bg-stone-50 border border-stone-200 rounded-xl px-4 text-sm font-medium outline-none focus:border-emerald-700"
              />
            </div>
          </div>
        </section>

        {/* Hero Settings */}
        <section className="bg-white rounded-2xl p-6 sm:p-8 border border-stone-200 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-emerald-50 rounded-xl text-emerald-800">
                <ImageIcon className="w-5 h-5" />
              </div>
              <h2 className="font-display text-xl font-bold text-stone-900">Khung giới thiệu bên trái Trang chủ</h2>
            </div>
            <button
              type="button"
              onClick={() => updateSection('hero', 'imageUrl', FARM_ASSETS.heroFarm)}
              className="text-xs font-bold text-emerald-800 hover:underline"
            >
              Dùng ảnh trại nấm mặc định
            </button>
          </div>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase text-stone-500 tracking-wider">
                Tiêu đề khung giới thiệu
              </label>
              <input
                type="text"
                value={formData.hero.title}
                onChange={(e) => updateSection('hero', 'title', e.target.value)}
                className="w-full h-11 bg-stone-50 border border-stone-200 rounded-xl px-4 text-sm font-semibold outline-none focus:border-emerald-700"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase text-stone-500 tracking-wider">
                Lời giới thiệu trang trại
              </label>
              <textarea
                value={formData.hero.subtitle}
                onChange={(e) => updateSection('hero', 'subtitle', e.target.value)}
                rows={3}
                className="w-full bg-stone-50 border border-stone-200 rounded-xl p-4 text-sm outline-none focus:border-emerald-700 resize-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase text-stone-500 tracking-wider">
                Ảnh bìa (URL)
              </label>
              <input
                type="text"
                value={formData.hero.imageUrl}
                onChange={(e) => updateSection('hero', 'imageUrl', e.target.value)}
                className="w-full h-11 bg-stone-50 border border-stone-200 rounded-xl px-4 text-sm font-medium outline-none focus:border-emerald-700"
              />
              {formData.hero.imageUrl && (
                <div className="mt-3 aspect-[21/9] rounded-2xl overflow-hidden bg-stone-100 border border-stone-200">
                  <img
                    src={formData.hero.imageUrl}
                    alt="Xem trước ảnh bìa"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Footer Settings */}
        <section className="bg-white rounded-2xl p-6 sm:p-8 border border-stone-200 space-y-5">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-stone-100 rounded-xl text-stone-700">
              <Globe className="w-5 h-5" />
            </div>
            <h2 className="font-display text-xl font-bold text-stone-900">Liên hệ & Chân trang</h2>
          </div>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase text-stone-500 tracking-wider">
                Giới thiệu ngắn về trại
              </label>
              <textarea
                value={formData.footer.description}
                onChange={(e) => updateSection('footer', 'description', e.target.value)}
                rows={2}
                className="w-full bg-stone-50 border border-stone-200 rounded-xl p-4 text-sm outline-none focus:border-emerald-700 resize-none"
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase text-stone-500 tracking-wider flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5" /> Địa chỉ trại nấm
                </label>
                <input
                  type="text"
                  value={formData.footer.address}
                  onChange={(e) => updateSection('footer', 'address', e.target.value)}
                  className="w-full h-11 bg-stone-50 border border-stone-200 rounded-xl px-4 text-sm font-medium outline-none focus:border-emerald-700"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase text-stone-500 tracking-wider flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5" /> Số điện thoại / Zalo
                </label>
                <input
                  type="text"
                  value={formData.footer.phone}
                  onChange={(e) => updateSection('footer', 'phone', e.target.value)}
                  className="w-full h-11 bg-stone-50 border border-stone-200 rounded-xl px-4 text-sm font-mono tabular-nums font-medium outline-none focus:border-emerald-700"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase text-stone-500 tracking-wider flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5" /> Email
                </label>
                <input
                  type="email"
                  value={formData.footer.email}
                  onChange={(e) => updateSection('footer', 'email', e.target.value)}
                  className="w-full h-11 bg-stone-50 border border-stone-200 rounded-xl px-4 text-sm font-medium outline-none focus:border-emerald-700"
                />
              </div>
            </div>
          </div>
        </section>
      </div>

      <div className="p-5 bg-emerald-50 rounded-2xl border border-emerald-200 flex items-center gap-4">
        <CheckCircle2 className="w-6 h-6 text-emerald-800 shrink-0" />
        <p className="text-sm text-emerald-950 font-medium">
          Mọi thay đổi sau khi lưu sẽ hiển thị ngay trên trang bán nấm của bạn.
        </p>
      </div>
    </div>
  );
};
