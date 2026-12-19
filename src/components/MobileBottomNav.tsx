import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from './AuthProvider';
import {
  ClipboardList,
  Gift,
  LayoutGrid,
  ShoppingCart,
  Store,
  UserCircle2,
} from 'lucide-react';

interface NavTab {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  match: (pathname: string) => boolean;
  badge?: number;
}

export const shouldShowMobileBottomNav = (pathname: string): boolean => {
  if (pathname.startsWith('/product/')) return false;
  if (pathname === '/add-product') return false;
  return true;
};

export const MobileBottomNav: React.FC = () => {
  const { user, profile, cartCount } = useAuth();
  const location = useLocation();
  const isAdmin = profile?.role === 'admin' || user?.email === 'nguyencam94@gmail.com';

  if (!shouldShowMobileBottomNav(location.pathname)) {
    return null;
  }

  const tabs: NavTab[] = [
    {
      to: '/',
      label: 'Mua nấm',
      icon: Store,
      match: (p) => p === '/',
    },
    {
      to: '/vong-quay',
      label: 'Vòng quay',
      icon: Gift,
      match: (p) => p === '/vong-quay',
    },
    {
      to: '/profile/orders',
      label: 'Đơn hàng',
      icon: ClipboardList,
      match: (p) => p.startsWith('/profile/orders'),
    },
    isAdmin
      ? {
          to: '/admin',
          label: 'Quản lý',
          icon: LayoutGrid,
          match: (p) => p.startsWith('/admin'),
        }
      : {
          to: '/cart',
          label: 'Giỏ hàng',
          icon: ShoppingCart,
          match: (p) => p === '/cart',
          badge: cartCount,
        },
    {
      to: '/profile',
      label: user ? 'Tôi' : 'Tài khoản',
      icon: UserCircle2,
      match: (p) => p === '/profile' || p === '/profile/settings',
    },
  ];

  return (
    <nav
      aria-label="Thanh điều hướng di động"
      className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-white/95 backdrop-blur-lg border-t border-stone-200/90 pb-safe shadow-[0_-4px_20px_rgba(28,25,23,0.04)]"
    >
      <div className="grid grid-cols-5 h-16 items-stretch">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = tab.match(location.pathname);

          return (
            <Link
              key={tab.to}
              to={tab.to}
              className={`relative flex flex-col items-center justify-center gap-1 transition-colors active:scale-95 ${
                active ? 'text-emerald-800' : 'text-stone-500 hover:text-stone-800'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 bg-emerald-800 rounded-b-full"
                />
              )}
              <span className="relative inline-flex items-center justify-center">
                <Icon className={`w-[22px] h-[22px] ${active ? 'stroke-[2.4]' : 'stroke-[1.9]'}`} />
                {tab.badge && tab.badge > 0 ? (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-emerald-800 text-white text-[10px] font-mono font-bold leading-none flex items-center justify-center tabular-nums">
                    {tab.badge > 99 ? '99+' : tab.badge}
                  </span>
                ) : null}
              </span>
              <span className={`text-[10.5px] leading-none tracking-tight ${active ? 'font-bold' : 'font-medium'}`}>
                {tab.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
};
