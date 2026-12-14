import React, { useEffect } from 'react';
import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { MarketplaceProvider } from './context/MarketplaceContext';
import { Navbar } from './components/layout/Navbar';
import { Footer } from './components/layout/Footer';
import { ProtectedRoute } from './components/common/ProtectedRoute';
import { FirebaseErrorBoundary } from './components/common/FirebaseErrorBoundary';
import { PageTransition } from './components/common/MotionPrimitives';

import { HomePage } from './pages/public/HomePage';
import { MarketplacePage } from './pages/public/MarketplacePage';
import { ListingDetailPage } from './pages/public/ListingDetailPage';
import { PostListingPage } from './pages/public/PostListingPage';
import { SellerProfilePage } from './pages/public/SellerProfilePage';
import { AuctionsHubPage } from './pages/public/AuctionsHubPage';
import { LiveAuctionsPage } from './pages/public/LiveAuctionsPage';
import { UpcomingAuctionsPage } from './pages/public/UpcomingAuctionsPage';
import { CategoriesPage } from './pages/public/CategoriesPage';
import { ComparePage } from './pages/public/ComparePage';
import { SavedProductsPage } from './pages/public/SavedProductsPage';
import { ProductDetailPage } from './pages/product/ProductDetailPage';
import { CompareTray } from './components/marketplace/CompareTray';
import { WishlistAuthModal } from './components/common/WishlistAuthModal';
import { AboutPage } from './pages/public/AboutPage';
import { ServicesPage } from './pages/public/ServicesPage';
import { ContactPage } from './pages/public/ContactPage';
import { SellThroughGlobalPage } from './pages/public/SellThroughGlobalPage';
import { LogisticsInspectionPage } from './pages/public/LogisticsInspectionPage';
import { PricingPlansPage } from './pages/public/PricingPlansPage';
import { BulkUploadPage } from './pages/public/BulkUploadPage';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { BuyerDashboard } from './pages/buyer/BuyerDashboard';
import { SellerDashboard } from './pages/seller/SellerDashboard';
import { DualPortalPage } from './pages/portal/DualPortalPage';
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { STAFF_ROLES } from './utils/rbac';

const ScrollToTop: React.FC = () => {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      const targetId = hash.slice(1);
      const tryScroll = () => {
        const el = document.getElementById(targetId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return true;
        }
        return false;
      };
      if (!tryScroll()) {
        const timer = window.setTimeout(tryScroll, 80);
        return () => window.clearTimeout(timer);
      }
      return;
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
};

const PublicLayout: React.FC = () => (
  <div className="flex min-h-screen flex-col bg-[#F4F6F9] text-[#0F172A]">
    <Navbar />
    <main className="flex-1">
      <PageTransition>
        <Outlet />
      </PageTransition>
    </main>
    <Footer />
    <CompareTray />
    <WishlistAuthModal />
  </div>
);

export default function App() {
  return (
    <FirebaseErrorBoundary>
      <AuthProvider>
        <MarketplaceProvider>
          <BrowserRouter>
            <ScrollToTop />
            <Routes>
              {/* Public Website & Marketplace Routes */}
              <Route element={<PublicLayout />}>
                <Route path="/" element={<HomePage />} />
                <Route path="/marketplace" element={<MarketplacePage />} />
                <Route path="/listing/:id" element={<ListingDetailPage />} />
                <Route path="/post-ad" element={<PostListingPage />} />
                <Route path="/seller/:id" element={<SellerProfilePage />} />
                <Route path="/auctions" element={<AuctionsHubPage />} />
                <Route path="/live-auctions" element={<LiveAuctionsPage />} />
                <Route path="/upcoming-auctions" element={<UpcomingAuctionsPage />} />
                <Route path="/categories" element={<CategoriesPage />} />
                <Route path="/saved" element={<SavedProductsPage />} />
                <Route path="/compare" element={<ComparePage />} />
                <Route path="/auction/:id" element={<ProductDetailPage />} />
                <Route path="/about" element={<AboutPage />} />
                <Route path="/services" element={<ServicesPage />} />
                <Route path="/contact" element={<ContactPage />} />
                <Route path="/sell-through-global" element={<SellThroughGlobalPage />} />
                <Route path="/request-auction" element={<SellThroughGlobalPage />} />
                <Route path="/logistics-inspection" element={<LogisticsInspectionPage />} />
                <Route path="/pricing" element={<PricingPlansPage />} />
                <Route path="/bulk-upload" element={<BulkUploadPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
              </Route>

              {/* Role-Protected Dashboards */}
              <Route
                path="/dashboard/buyer"
                element={
                  <ProtectedRoute allowedRoles={['buyer']}>
                    <BuyerDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/seller"
                element={
                  <ProtectedRoute allowedRoles={['seller']}>
                    <SellerDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/both"
                element={
                  <ProtectedRoute allowedRoles={['both']}>
                    <DualPortalPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/admin"
                element={
                  <ProtectedRoute allowedRoles={STAFF_ROLES}>
                    <AdminDashboard />
                  </ProtectedRoute>
                }
              />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </MarketplaceProvider>
      </AuthProvider>
    </FirebaseErrorBoundary>
  );
}
