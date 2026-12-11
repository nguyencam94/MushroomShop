import React from 'react';
import { ArrowDown } from 'lucide-react';
import { useSettings } from './SettingsProvider';
import { FARM_ASSETS } from '../lib/farmAssets';

export const HeroSlider: React.FC = () => {
  const { settings } = useSettings();

  const heroImage = settings.hero.imageUrl || FARM_ASSETS.heroFarm;

  const scrollToHarvest = () => {
    const el = document.getElementById('harvest-today');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <section className="relative overflow-hidden rounded-2xl bg-stone-900 border border-stone-200">
      <div className="relative w-full aspect-[16/10] sm:aspect-[16/7] max-h-[520px]">
        <img
          src={heroImage}
          alt={settings.hero.title}
          className="absolute inset-0 w-full h-full object-cover"
          referrerPolicy="no-referrer"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-stone-950/90 via-stone-950/45 to-stone-950/15 flex items-end">
          <div className="p-6 sm:p-12 lg:p-14 max-w-2xl space-y-3 sm:space-y-4">
            <p className="text-xs sm:text-sm font-medium text-emerald-200 tracking-wide">
              Thu hoạch sáng sớm · Giao tươi trong ngày
            </p>
            <h1 className="text-2xl sm:text-4xl lg:text-5xl font-semibold text-white tracking-tight leading-[1.12] text-balance font-display">
              {settings.hero.title}
            </h1>
            <p className="text-stone-200 text-sm sm:text-base leading-relaxed max-w-xl line-clamp-3 sm:line-clamp-none">
              {settings.hero.subtitle}
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={scrollToHarvest}
                className="inline-flex items-center gap-2.5 bg-white text-stone-900 px-5 py-3 rounded-lg text-sm font-semibold hover:bg-emerald-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Xem sản lượng hôm nay</span>
                <ArrowDown className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
