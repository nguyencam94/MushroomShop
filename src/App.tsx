import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './components/AuthProvider';
import { Navbar } from './components/Navbar';
import { Home } from './pages/Home';
import { ProductDetail } from './pages/ProductDetail';
import { AddProduct } from './pages/AddProduct';
import { Cart } from './pages/Cart';
import { AdminDashboard } from './pages/AdminDashboard';
import { SearchResults } from './pages/SearchResults';
import { Profile } from './pages/Profile';
import { ProfileOrders } from './pages/ProfileOrders';
import { AccountSettings } from './pages/AccountSettings';
import { Groups } from './pages/Groups';
import { GroupDetail } from './pages/GroupDetail';
import { GroupOrderDetail } from './pages/GroupOrderDetail';
import { AdminSettings } from './pages/AdminSettings';
import { LuckyWheelPage } from './pages/LuckyWheelPage';
import { Footer } from './components/Footer';
import { MobileBottomNav } from './components/MobileBottomNav';
import { SettingsProvider } from './components/SettingsProvider';
import { useEffect } from 'react';
import { testFirestoreConnection } from './lib/firebase';

function AppContent() {
  useEffect(() => {
    testFirestoreConnection();
  }, []);

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-stone-900 font-sans selection:bg-emerald-800 selection:text-white flex flex-col">
      <Navbar />
      <main className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pb-24 md:pb-20 flex-grow w-full">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/product/:id" element={<ProductDetail />} />
          <Route path="/add-product" element={<AddProduct />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/admin" element={<AdminDashboard />} />
          <Route path="/admin/settings" element={<AdminSettings />} />
          <Route path="/search" element={<SearchResults />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/profile/settings" element={<AccountSettings />} />
          <Route path="/profile/orders" element={<ProfileOrders />} />
          <Route path="/groups" element={<Groups />} />
          <Route path="/groups/:id" element={<GroupDetail />} />
          <Route path="/groups/:groupId/orders/:orderId" element={<GroupOrderDetail />} />
          <Route path="/vong-quay" element={<LuckyWheelPage />} />
        </Routes>
      </main>
      <Footer />
      <MobileBottomNav />
      <Toaster
        position="top-center"
        toastOptions={{
          className: 'font-semibold text-sm rounded-2xl shadow-lg border border-stone-200',
          duration: 2800,
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <SettingsProvider>
        <Router>
          <AppContent />
        </Router>
      </SettingsProvider>
    </AuthProvider>
  );
}
