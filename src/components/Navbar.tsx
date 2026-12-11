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
    <header className="sticky top-0 z-50 w-full bg-[#FAF9F6]/90 backdrop-blur-md border-b border-stone-200/80">
      <div className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex justify-between h-12 md:h-16 items-center gap-3 md:gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <Link
            to="/"
            className="flex items-center gap-2 sm:gap-2.5 text-base sm:text-xl font-bold tracking-tight text-stone-900 whitespace-nowrap shrink-0 font-display"
          >
            {settings.header.logoUrl ? (
              <img
                src={settings.header.logoUrl}
                className="w-6 h-6 sm:w-7 sm:h-7 object-contain rounded-md"
                alt={settings.header.title}
                referrerPolicy="no-referrer"
              />
            ) : (
              <Sprout className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-800 shrink-0" aria-hidden="true" />
            )}
            <span>{settings.header.title}</span>
          </Link>

          {/* Zone 2: 3-4 clean single-line navigation links */}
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
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {user ? (
              <>
                <Link
                  to="/cart"
                  className="relative flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm font-medium text-stone-700 hover:text-stone-900 hover:bg-stone-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  aria-label="Giỏ hàng"
                >
                  <ShoppingCart className="w-4 h-4" />
                  <span className="hidden sm:inline">Giỏ hàng</span>
                  {cartCount > 0 && (
                    <span className="font-mono text-xs font-semibold text-emerald-800 tabular-nums">
                      ({cartCount})
                    </span>
                  )}
                </Link>

                <Link
                  to="/profile"
                  className="flex items-center gap-2 px-1.5 sm:px-2 py-1 rounded-lg hover:bg-stone-100 transition-colors shrink-0"
                  title="Tài khoản"
                >
                  <img
                    src={user.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.email}`}
                    alt={user.displayName || 'Người dùng'}
                    className="w-6 h-6 sm:w-7 sm:h-7 rounded-full border border-stone-200 object-cover"
                    referrerPolicy="no-referrer"
                  />
                  <span className="hidden lg:inline text-xs font-semibold text-stone-800 max-w-[110px] truncate">
                    {profile?.nickname || user.displayName || 'Tài khoản'}
                  </span>
                </Link>

                <button
                  onClick={() => logout()}
                  className="p-1.5 sm:p-2 text-stone-400 hover:text-red-600 hover:bg-stone-100 rounded-lg transition-colors shrink-0"
                  title="Đăng xuất"
                  aria-label="Đăng xuất"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/cart"
                  className="relative flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm font-medium text-stone-700 hover:text-stone-900 hover:bg-stone-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  aria-label="Giỏ hàng"
                >
                  <ShoppingCart className="w-4 h-4" />
                  <span className="hidden sm:inline">Giỏ hàng</span>
                  {cartCount > 0 && (
                    <span className="font-mono text-xs font-semibold text-emerald-800 tabular-nums">
                      ({cartCount})
                    </span>
                  )}
                </Link>

                <button
                  onClick={() => loginWithGoogle()}
                  className="flex items-center gap-1.5 sm:gap-2 bg-stone-900 text-white px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-semibold hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <LogIn className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  <span>Đăng nhập</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Mobile Secondary Single-Row Nav (slimmed for mobile single-screen fit) */}
        <div className="flex md:hidden items-center gap-4 pb-1.5 overflow-x-auto text-[11px] border-t border-stone-100 pt-1">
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
                Cài đặt
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
};
