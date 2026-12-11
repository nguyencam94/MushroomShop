import React, { createContext, useContext, useEffect, useState } from 'react';
import { db } from '../lib/firebase';
import { doc, onSnapshot, setDoc, serverTimestamp } from 'firebase/firestore';
import { useAuth } from './AuthProvider';
import { FARM_ASSETS } from '../lib/farmAssets';

export interface AppSettings {
  header: {
    title: string;
    logoUrl: string;
  };
  footer: {
    description: string;
    address: string;
    phone: string;
    email: string;
    facebookUrl: string;
    instagramUrl: string;
    twitterUrl: string;
  };
  hero: {
    title: string;
    subtitle: string;
    imageUrl: string;
  };
}

const DEFAULT_SETTINGS: AppSettings = {
  header: {
    title: 'Trại Nấm Sò',
    logoUrl: '',
  },
  footer: {
    description: 'Trang trại trồng nấm sò hữu cơ trên mùn cưa cao su sạch. Thu hoạch lúc 5 giờ sáng mỗi ngày và giao tươi tận bếp trong ngày.',
    address: 'Thôn Đồng Lạc, Xã Tân Tiến, Gia Lâm, Hà Nội',
    phone: '0912 345 678',
    email: 'trai@namsotuoi.vn',
    facebookUrl: '#',
    instagramUrl: '#',
    twitterUrl: '#',
  },
  hero: {
    title: 'Nấm Sò Tươi Thu Hoạch Sáng Nay',
    subtitle: 'Mỗi sáng nhà trại hái mới từ 10 đến 30 cân nấm sò sạch không thuốc bảo quản. Chọn số cân bạn cần và đặt giao ngay trong ngày.',
    imageUrl: FARM_ASSETS.heroFarm,
  },
};

interface SettingsContextType {
  settings: AppSettings;
  loading: boolean;
  isAdmin: boolean;
  updateSettings: (newSettings: Partial<AppSettings>) => Promise<void>;
}

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const { user } = useAuth();
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (user) {
      setIsAdmin(user.email === 'nguyencam94@gmail.com');
    } else {
      setIsAdmin(false);
    }
  }, [user]);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'appSettings', 'farm_config'), (snap) => {
      if (snap.exists()) {
        const data = snap.data() as AppSettings;
        setSettings({
          ...DEFAULT_SETTINGS,
          ...data,
          header: { ...DEFAULT_SETTINGS.header, ...data.header },
          footer: { ...DEFAULT_SETTINGS.footer, ...data.footer },
          hero: { ...DEFAULT_SETTINGS.hero, ...data.hero },
        });
      }
      setLoading(false);
    }, (error) => {
      console.warn("Could not load farm_config from Firestore (using defaults):", error);
      setLoading(false);
    });

    return () => unsub();
  }, []);

  const updateSettings = async (newSettings: Partial<AppSettings>) => {
    if (!isAdmin) throw new Error('Permission denied');
    
    await setDoc(doc(db, 'appSettings', 'farm_config'), {
      ...settings,
      ...newSettings,
      updatedAt: serverTimestamp(),
      updatedBy: user?.uid
    }, { merge: true });
  };

  return (
    <SettingsContext.Provider value={{ settings, loading, isAdmin, updateSettings }}>
      {children}
    </SettingsContext.Provider>
  );
};

export const useSettings = () => {
  const context = useContext(SettingsContext);
  if (context === undefined) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return context;
};
