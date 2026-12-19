import React, { useEffect, useState } from 'react';
import { useAuth } from '../components/AuthProvider';
import { useNavigate } from 'react-router-dom';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db, loginWithGoogle, logout } from '../lib/firebase';
import { getGuestOrders, getLocalAvailableVouchers } from '../lib/guestStore';
import { useSettings } from '../components/SettingsProvider';
import {
  UserCircle,
  ShoppingBag,
  Settings,
  ChevronRight,
  BadgeCheck,
  Copy,
  LogOut,
  LogIn,
  Loader2,
  Store,
  Sprout,
  Gift,
  Phone,
  MapPin,
} from 'lucide-react';
import toast from 'react-hot-toast';

export const Profile: React.FC = () => {
  const { user, profile, loading: authLoading, cartCount } = useAuth();
  const { settings } = useSettings();
  const navigate = useNavigate();
  const [orderCount, setOrderCount] = useState<number>(0);

  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'orders'), where('userId', '==', user.uid));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setOrderCount(snapshot.size);
      },
      (err) => {
        console.error('Order count listener error:', err);
      }
    );
    return () => unsubscribe();
  }, [user]);

  if (authLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-700" />
      </div>
    );
  }

  if (!user) {
    const guestOrdersCount = getGuestOrders().length;
    const guestVouchersCount = getLocalAvailableVouchers().length;
    const guestMenu = [
      {
        title: 'Đơn đặt nấm của tôi',
        subtitle: guestOrdersCount > 0 ? `${guestOrdersCount} đơn đã lưu trên thiết bị này` : 'Xem lại đơn đã đặt nhanh',
        icon: ShoppingBag,
        iconClass: 'bg-emerald-50 text-emerald-800',
        path: '/profile/orders',
      },
      {
        title: 'Vòng quay & Voucher',
        subtitle: guestVouchersCount > 0 ? `Bạn đang có ${guestVouchersCount} voucher chưa dùng` : 'Quay thưởng sau mỗi đơn hàng',
        icon: Gift,
        iconClass: 'bg-amber-50 text-amber-800',
        path: '/vong-quay',
      },
      {
        title: 'Giỏ hàng hiện tại',
        subtitle: cartCount > 0 ? `${cartCount} mục trong giỏ` : 'Thêm nấm tươi để đặt nhiều loại',
        icon: Store,
        iconClass: 'bg-stone-100 text-stone-700',
        path: '/cart',
      },
    ];

    return (
      <div className="max-w-2xl mx-auto py-5 sm:py-10 space-y-5">
        <header className="bg-white p-5 sm:p-7 rounded-2xl sm:rounded-3xl border border-stone-200 space-y-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-emerald-50 text-emerald-800 flex items-center justify-center shrink-0">
              <UserCircle className="w-9 h-9" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-xl sm:text-2xl font-bold text-stone-900">
                Khách mua hàng
              </h1>
              <p className="text-xs sm:text-sm text-stone-500 mt-0.5 leading-relaxed">
                Bạn vẫn đặt nấm, quay thưởng và bình luận bình thường không cần đăng nhập.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => loginWithGoogle()}
            className="w-full h-11 sm:h-12 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>Đăng nhập bằng Google để đồng bộ</span>
          </button>
        </header>

        <div className="bg-white rounded-2xl border border-stone-200 divide-y divide-stone-100 overflow-hidden">
          {guestMenu.map((item) => (
            <button
              key={item.path}
              type="button"
              onClick={() => navigate(item.path)}
              className="w-full text-left p-4 flex items-center gap-3.5 hover:bg-stone-50 active:bg-stone-100 transition-colors cursor-pointer"
            >
              <div className={`w-10 h-10 rounded-xl ${item.iconClass} flex items-center justify-center shrink-0`}>
                <item.icon className="w-5 h-5" />
              </div>
              <div className="flex-grow min-w-0">
                <h2 className="text-sm font-bold text-stone-900 truncate">{item.title}</h2>
                <p className="text-xs text-stone-500 truncate mt-0.5">{item.subtitle}</p>
              </div>
              <ChevronRight className="w-4 h-4 text-stone-300 shrink-0" />
            </button>
          ))}
        </div>

        <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-2.5 text-xs text-stone-600">
          <p className="font-bold text-stone-900 text-sm">Liên hệ {settings.header.title}</p>
          {settings.footer.phone && (
            <a
              href={`tel:${settings.footer.phone}`}
              className="flex items-center gap-2 text-emerald-800 font-mono font-bold tabular-nums"
            >
              <Phone className="w-4 h-4 shrink-0" />
              <span>{settings.footer.phone}</span>
            </a>
          )}
          {settings.footer.address && (
            <div className="flex items-start gap-2">
              <MapPin className="w-4 h-4 text-stone-400 shrink-0 mt-0.5" />
              <span>{settings.footer.address}</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  const isAdmin = profile?.role === 'admin' || user?.email === 'nguyencam94@gmail.com';

  const menuItems = [
    ...(isAdmin
      ? [
          {
            title: 'Quản lý trại nấm & sản lượng',
            subtitle: 'Đăng số cân nấm mỗi ngày và xử lý đơn khách đặt',
            icon: Sprout,
            iconClass: 'bg-emerald-50 text-emerald-800',
            path: '/admin',
          },
          {
            title: 'Cài đặt trang trại',
            subtitle: 'Chỉnh sửa tên trại, ảnh bìa và thông tin liên hệ',
            icon: Settings,
            iconClass: 'bg-stone-100 text-stone-700',
            path: '/admin/settings',
          },
        ]
      : []),
    {
      title: 'Đơn đặt nấm của tôi',
      subtitle: 'Theo dõi trạng thái hái nấm và giao nhận',
      icon: ShoppingBag,
      iconClass: 'bg-emerald-50 text-emerald-800',
      path: '/profile/orders',
    },
    {
      title: 'Thông tin giao nhận',
      subtitle: 'Lưu sẵn họ tên, số điện thoại và địa chỉ nhận nấm',
      icon: UserCircle,
      iconClass: 'bg-amber-50 text-amber-800',
      path: '/profile/settings',
    },
  ];

  return (
    <div className="max-w-4xl mx-auto py-8 sm:py-10 space-y-8">
      {/* Header Card */}
      <header className="bg-white p-6 sm:p-8 rounded-3xl border border-stone-200 flex flex-col md:flex-row items-center gap-6">
        <div className="relative shrink-0">
          {user.photoURL ? (
            <img
              src={user.photoURL}
              alt="Ảnh đại diện"
              className="w-24 h-24 rounded-2xl border border-stone-200 object-cover"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="w-24 h-24 rounded-2xl border border-stone-200 bg-stone-100 flex items-center justify-center text-stone-500">
              <UserCircle className="w-12 h-12" />
            </div>
          )}
          <div className="absolute -bottom-1.5 -right-1.5 bg-emerald-700 p-1.5 rounded-xl text-white border-2 border-white">
            <BadgeCheck className="w-4 h-4" />
          </div>
        </div>

        <div className="text-center md:text-left flex-grow space-y-2">
          <div className="flex flex-col md:flex-row md:items-center gap-2 md:gap-3">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-stone-900">
              {profile?.nickname || user.displayName || 'Khách hàng'}
            </h1>
            {isAdmin && (
              <span className="text-xs font-bold text-emerald-800 uppercase tracking-wider">
                · Chủ trang trại
              </span>
            )}
          </div>
          <p className="text-stone-500 text-sm">{user.email}</p>

          <div className="flex flex-wrap items-center justify-center md:justify-start gap-5 pt-2">
            <div>
              <p className="font-mono tabular-nums text-xl font-bold text-stone-900">{orderCount}</p>
              <p className="text-xs font-semibold text-stone-500">Đơn đã đặt</p>
            </div>
            {profile?.personalId && (
              <>
                <div className="w-px h-8 bg-stone-200" />
                <div className="flex items-center gap-2">
                  <div>
                    <p className="font-mono tabular-nums text-sm font-bold text-stone-800">
                      {profile.personalId}
                    </p>
                    <p className="text-xs font-semibold text-stone-500">Mã khách hàng</p>
                  </div>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(profile.personalId!);
                      toast.success('Đã sao chép mã!');
                    }}
                    className="p-1.5 rounded-lg border border-stone-200 text-stone-500 hover:text-stone-900"
                    aria-label="Sao chép mã"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Action Menu Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {menuItems.map((item) => (
          <button
            key={item.path}
            onClick={() => navigate(item.path)}
            className="text-left group bg-white p-5 sm:p-6 rounded-2xl border border-stone-200 flex items-center gap-4 hover:border-emerald-700 transition-colors"
          >
            <div className={`w-12 h-12 rounded-xl ${item.iconClass} flex items-center justify-center shrink-0`}>
              <item.icon className="w-6 h-6" />
            </div>
            <div className="flex-grow min-w-0">
              <h2 className="text-base font-bold text-stone-900 truncate">{item.title}</h2>
              <p className="text-xs text-stone-500 line-clamp-1 mt-0.5">{item.subtitle}</p>
            </div>
            <ChevronRight className="w-5 h-5 text-stone-300 group-hover:text-emerald-800 transition-colors shrink-0" />
          </button>
        ))}
      </div>

      {/* Footer Actions */}
      <div className="flex flex-col sm:flex-row gap-3">
        <button
          onClick={() => logout().then(() => navigate('/'))}
          className="flex-1 h-12 bg-white border border-red-200 text-red-600 rounded-xl font-bold text-sm flex items-center justify-center gap-2 hover:bg-red-50 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          Đăng xuất tài khoản
        </button>
        <button
          onClick={() => navigate('/')}
          className="flex-1 h-12 bg-emerald-800 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 hover:bg-emerald-900 transition-colors"
        >
          <Store className="w-4 h-4" />
          Quay lại trang trại
        </button>
      </div>
    </div>
  );
};
