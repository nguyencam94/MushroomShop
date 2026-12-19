import React from 'react';
import { Link } from 'react-router-dom';
import { useSettings } from './SettingsProvider';
import { Sprout, Mail, Phone, MapPin } from 'lucide-react';

export const Footer: React.FC = () => {
  const { settings } = useSettings();
  const { footer, header } = settings;

  return (
    <footer className="hidden md:block bg-[#F3F1EC] border-t border-stone-200 pt-12 pb-10 mt-16">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-12 mb-10">
          <div className="space-y-4 sm:col-span-2 lg:col-span-2">
            <Link to="/" className="inline-flex items-center gap-2 text-lg font-bold text-stone-900 font-display">
              <Sprout className="w-5 h-5 text-emerald-800" />
              <span>{header.title}</span>
            </Link>
            <p className="text-stone-600 text-sm leading-relaxed max-w-md">
              {footer.description}
            </p>
          </div>

          <div>
            <h4 className="font-semibold text-stone-900 mb-3 text-sm">Điều hướng</h4>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link to="/" className="text-stone-600 hover:text-emerald-800 transition-colors">
                  Nấm thu hoạch hôm nay
                </Link>
              </li>
              <li>
                <Link to="/cart" className="text-stone-600 hover:text-emerald-800 transition-colors">
                  Giỏ hàng đặt mua
                </Link>
              </li>
              <li>
                <Link to="/profile/orders" className="text-stone-600 hover:text-emerald-800 transition-colors">
                  Theo dõi đơn hàng
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-semibold text-stone-900 mb-3 text-sm">Liên hệ nhà trại</h4>
            <ul className="space-y-3 text-sm text-stone-600">
              <li className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-emerald-800 shrink-0 mt-0.5" />
                <span>{footer.address}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-emerald-800 shrink-0" />
                <span className="font-mono tabular-nums">{footer.phone}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-emerald-800 shrink-0" />
                <span>{footer.email}</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 border-t border-stone-200/80 flex flex-col sm:flex-row justify-between items-center gap-4 text-xs text-stone-500">
          <p>© 2026 {header.title}. Nấm sò sạch hái mới mỗi ngày.</p>
          <p>Thanh toán tiền mặt khi nhận hàng (COD) hoặc chuyển khoản.</p>
        </div>
      </div>
    </footer>
  );
};
