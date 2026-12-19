import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from './AuthProvider';
import { useSettings } from './SettingsProvider';
import { loginWithGoogle, logout } from '../lib/firebase';
import { ShoppingCart, LogIn, LogOut, Sprout } from 'lucide-react';

export const Navbar: React.FC = () => {
  const { user, profile, cartCount } = useAuth();
  const { settings } = useSettings();
  const location = useLocation();
  const isAdmin = profile?.role === 'admin' || user?.email === 'nguyencam94@gmail.com';

  const navLinkClass = (path: string) =>
    `text-xs md:text-sm font-medium transition-colors whitespace-nowrap shrink-0 pb-0.5 border-b-2 ${
      location.pathname === path
        ? 'text-emerald-900 border-emerald-700 font-semibold'
        : 'text-stone-600 border-transparent hover:text-stone-900 hover:border-stone-300'
    }`;

  return (
    <header className="sticky top-0 z-50 w-full bg-[#FAF9F6]/95 backdrop-blur-lg border-b border-stone-200/80">
      <div className="max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8">
        <div className="flex justify-between h-[52px] md:h-16 items-center gap-3 md:gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <Link
            to="/"
            className="flex items-center gap-2 sm:gap-2.5 text-[15px] sm:text-xl font-bold tracking-tight text-stone-900 whitespace-nowrap shrink-0 font-display"
          >
            {settings.header.logoUrl ? (
              <img
                src={settings.header.logoUrl}
                className="w-7 h-7 object-contain rounded-lg"
                alt={settings.header.title}
                referrerPolicy="no-referrer"
              />
            ) : (
              <span className="w-7 h-7 rounded-lg bg-emerald-800/10 flex items-center justify-center shrink-0">
                <Sprout className="w-4 h-4 text-emerald-800" aria-hidden="true" />
              </span>
            )}
            <span>{settings.header.title}</span>
          </Link>

          {/* Zone 2: Desktop single-line navigation links */}
          <nav className="hidden md:flex items-center gap-7" aria-label="Điều hướng chính">
            <Link to="/" className={navLinkClass('/')}>
              Nấm hôm nay
            </Link>
            <Link to="/vong-quay" className={navLinkClass('/vong-quay')}>
              Vòng quay
            </Link>
            <Link to="/profile/orders" className={navLinkClass('/profile/orders')}>
              Đơn đã đặt
            </Link>
            {isAdmin && (
              <>
                <Link to="/admin" className={navLinkClass('/admin')}>
                  Quản lý trại
                </Link>
                <Link to="/admin/settings" className={navLinkClass('/admin/settings')}>
                  Cài đặt trang
                </Link>
              </>
            )}
          </nav>

          {/* Zone 3: Cart & Primary Account Action */}
          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <Link
              to="/cart"
              className="relative flex items-center justify-center gap-1.5 h-9 min-w-[36px] px-2.5 sm:px-3 text-xs sm:text-sm font-medium text-stone-700 hover:text-stone-900 hover:bg-stone-100 rounded-xl transition-colors whitespace-nowrap shrink-0"
              aria-label="Giỏ hàng"
            >
              <ShoppingCart className="w-[18px] h-[18px]" />
              <span className="hidden sm:inline">Giỏ hàng</span>
              {cartCount > 0 && (
                <span className="md:hidden absolute top-0.5 right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-emerald-800 text-white text-[10px] font-mono font-bold leading-none flex items-center justify-center tabular-nums">
                  {cartCount > 99 ? '99+' : cartCount}
                </span>
              )}
              {cartCount > 0 && (
                <span className="hidden md:inline font-mono text-xs font-semibold text-emerald-800 tabular-nums">
                  ({cartCount})
                </span>
              )}
            </Link>

            {user ? (
              <>
                <Link
                  to="/profile"
                  className="hidden md:flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-stone-100 transition-colors shrink-0"
                  title="Tài khoản"
                >
                  <img
                    src={user.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.email}`}
                    alt={user.displayName || 'Người dùng'}
                    className="w-7 h-7 rounded-full border border-stone-200 object-cover"
                    referrerPolicy="no-referrer"
                  />
                  <span className="hidden lg:inline text-xs font-semibold text-stone-800 max-w-[110px] truncate">
                    {profile?.nickname || user.displayName || 'Tài khoản'}
                  </span>
                </Link>

                <button
                  onClick={() => logout()}
                  className="hidden md:inline-flex p-2 text-stone-400 hover:text-red-600 hover:bg-stone-100 rounded-lg transition-colors shrink-0 cursor-pointer"
                  title="Đăng xuất"
                  aria-label="Đăng xuất"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            ) : (
              <button
                onClick={() => loginWithGoogle()}
                className="flex items-center gap-1.5 bg-stone-900 text-white h-9 px-3 sm:px-4 rounded-xl text-xs sm:text-sm font-semibold hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span>Đăng nhập</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
