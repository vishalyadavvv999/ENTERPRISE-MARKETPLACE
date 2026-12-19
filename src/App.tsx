import React, { Suspense, lazy, useEffect } from 'react';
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
import { SeoManager } from './components/common/SeoManager';
import { CompareTray } from './components/marketplace/CompareTray';
import { WishlistAuthModal } from './components/common/WishlistAuthModal';
import { HomePage } from './pages/public/HomePage';
import { STAFF_ROLES } from './utils/rbac';

const MarketplacePage = lazy(() =>
  import('./pages/public/MarketplacePage').then((m) => ({ default: m.MarketplacePage }))
);
const ListingDetailPage = lazy(() =>
  import('./pages/public/ListingDetailPage').then((m) => ({ default: m.ListingDetailPage }))
);
const PostListingPage = lazy(() =>
  import('./pages/public/PostListingPage').then((m) => ({ default: m.PostListingPage }))
);
const SellerProfilePage = lazy(() =>
  import('./pages/public/SellerProfilePage').then((m) => ({ default: m.SellerProfilePage }))
);
const AuctionsHubPage = lazy(() =>
  import('./pages/public/AuctionsHubPage').then((m) => ({ default: m.AuctionsHubPage }))
);
const LiveAuctionsPage = lazy(() =>
  import('./pages/public/LiveAuctionsPage').then((m) => ({ default: m.LiveAuctionsPage }))
);
const UpcomingAuctionsPage = lazy(() =>
  import('./pages/public/UpcomingAuctionsPage').then((m) => ({ default: m.UpcomingAuctionsPage }))
);
const CategoriesPage = lazy(() =>
  import('./pages/public/CategoriesPage').then((m) => ({ default: m.CategoriesPage }))
);
const ComparePage = lazy(() =>
  import('./pages/public/ComparePage').then((m) => ({ default: m.ComparePage }))
);
const SavedProductsPage = lazy(() =>
  import('./pages/public/SavedProductsPage').then((m) => ({ default: m.SavedProductsPage }))
);
const ProductDetailPage = lazy(() =>
  import('./pages/product/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage }))
);
const AboutPage = lazy(() =>
  import('./pages/public/AboutPage').then((m) => ({ default: m.AboutPage }))
);
const ServicesPage = lazy(() =>
  import('./pages/public/ServicesPage').then((m) => ({ default: m.ServicesPage }))
);
const ContactPage = lazy(() =>
  import('./pages/public/ContactPage').then((m) => ({ default: m.ContactPage }))
);
const SellThroughGlobalPage = lazy(() =>
  import('./pages/public/SellThroughGlobalPage').then((m) => ({
    default: m.SellThroughGlobalPage,
  }))
);
const LogisticsInspectionPage = lazy(() =>
  import('./pages/public/LogisticsInspectionPage').then((m) => ({
    default: m.LogisticsInspectionPage,
  }))
);
const PricingPlansPage = lazy(() =>
  import('./pages/public/PricingPlansPage').then((m) => ({ default: m.PricingPlansPage }))
);
const BulkUploadPage = lazy(() =>
  import('./pages/public/BulkUploadPage').then((m) => ({ default: m.BulkUploadPage }))
);
const LoginPage = lazy(() =>
  import('./pages/auth/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const RegisterPage = lazy(() =>
  import('./pages/auth/RegisterPage').then((m) => ({ default: m.RegisterPage }))
);
const BuyerDashboard = lazy(() =>
  import('./pages/buyer/BuyerDashboard').then((m) => ({ default: m.BuyerDashboard }))
);
const SellerDashboard = lazy(() =>
  import('./pages/seller/SellerDashboard').then((m) => ({ default: m.SellerDashboard }))
);
const DualPortalPage = lazy(() =>
  import('./pages/portal/DualPortalPage').then((m) => ({ default: m.DualPortalPage }))
);
const AdminDashboard = lazy(() =>
  import('./pages/admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);

const RouteLoadingFallback: React.FC = () => (
  <div
    role="status"
    aria-live="polite"
    className="flex min-h-[55vh] flex-col items-center justify-center gap-3 px-4 text-center text-[#64748B]"
  >
    <span className="h-7 w-7 animate-spin rounded-full border-2 border-[#CBD5E1] border-t-[#1E4FD6]" />
    <span className="text-xs font-medium">Loading marketplace workspace...</span>
  </div>
);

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
        const timer1 = window.setTimeout(() => {
          if (!tryScroll()) {
            window.setTimeout(tryScroll, 220);
          }
        }, 100);
        return () => window.clearTimeout(timer1);
      }
      return;
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
};

const PublicLayout: React.FC = () => (
  <div className="flex min-h-screen flex-col bg-[#F4F6F9] text-[#0F172A]">
    <a
      href="#main-content"
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-[#091729] focus:px-4 focus:py-2.5 focus:text-xs focus:font-semibold focus:text-white focus:shadow-lg"
    >
      Skip to main content
    </a>
    <Navbar />
    <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
      <PageTransition>
        <Suspense fallback={<RouteLoadingFallback />}>
          <Outlet />
        </Suspense>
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
            <SeoManager />
            <ScrollToTop />
            <Suspense fallback={<RouteLoadingFallback />}>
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
            </Suspense>
          </BrowserRouter>
        </MarketplaceProvider>
      </AuthProvider>
    </FirebaseErrorBoundary>
  );
}
