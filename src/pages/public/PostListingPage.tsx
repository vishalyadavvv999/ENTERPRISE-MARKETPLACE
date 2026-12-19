import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, FileSpreadsheet } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ProductPostingWizard } from '../../components/seller/ProductPostingWizard';
import { getDashboardPath, hasPermission, isStaffRole, ROLE_LABELS } from '../../utils/rbac';

export const PostListingPage: React.FC = () => {
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] py-16">
        <div className="mx-auto max-w-xl px-4">
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-8 text-center shadow-sm">
            <h1 className="font-display text-2xl font-bold text-[#0F233C]">
              Post Your Product Free — GLOBAL E-MARKETPLACE
            </h1>
            <p className="mt-2 text-sm text-[#64748B]">
              Sign in or register a free Seller or Buyer + Seller account to publish industrial
              machinery, raw materials, or export stock with zero listing fees during our initial
              2–3 month free launch.
            </p>
            <div className="mt-5 grid grid-cols-1 gap-2.5 text-left sm:grid-cols-3">
              {[
                { step: '1', title: 'Add Photos', desc: 'Title, category & images' },
                { step: '2', title: 'Price & Specs', desc: 'Stock, location & details' },
                { step: '3', title: 'Publish Free', desc: 'Review & submit at ₹0' },
              ].map((item) => (
                <div key={item.step} className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <p className="font-mono text-[11px] font-bold text-[#1E4FD6]">Step {item.step}</p>
                  <p className="mt-0.5 text-xs font-bold text-[#0F233C]">{item.title}</p>
                  <p className="text-[11px] text-[#64748B]">{item.desc}</p>
                </div>
              ))}
            </div>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                to="/login"
                state={{ from: '/post-ad' }}
                className="rounded-lg bg-[#1E4FD6] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#183FA8]"
              >
                Sign In to Post Free Product
              </Link>
              <Link
                to="/register"
                className="rounded-lg border border-[#E2E8F0] bg-white px-5 py-2.5 text-sm font-semibold text-[#0F233C] transition-colors hover:bg-[#F4F6F9]"
              >
                Free Business Registration
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const canPostMarketplace = Boolean(
    user &&
      (user.role === 'seller' ||
        user.role === 'both' ||
        user.role === 'admin' ||
        (isStaffRole(user.role) && hasPermission(user, 'moderate_listings')))
  );

  if (!canPostMarketplace) {
    const portalPath = getDashboardPath(user?.role);
    return (
      <div className="min-h-screen bg-[#F4F6F9] py-16">
        <div className="mx-auto max-w-xl px-4">
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-8 text-center shadow-sm">
            <p className="font-mono text-xs font-bold uppercase text-[#1E4FD6]">
              {user ? ROLE_LABELS[user.role] : 'Account'} Role Restriction
            </p>
            <h1 className="mt-2 font-display text-2xl font-bold text-[#0F233C]">
              Seller Account Required to Publish Products
            </h1>
            <p className="mt-2 text-sm text-[#64748B]">
              Your account is currently registered as a Buyer-only profile. Use a Seller or Buyer + Seller account to publish industrial products.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                to={portalPath}
                className="rounded-lg bg-[#0F233C] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E4FD6]"
              >
                Return to My Portal
              </Link>
              <Link
                to="/marketplace"
                className="rounded-lg border border-[#E2E8F0] bg-white px-5 py-2.5 text-sm font-semibold text-[#0F233C] transition-colors hover:bg-[#F4F6F9]"
              >
                Browse Marketplace
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F6F9] py-10">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-col justify-between gap-4 border-b border-[#E2E8F0] pb-5 sm:flex-row sm:items-end">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              <span>FREE LAUNCH (INITIAL 2–3 MONTHS) · Zero Listing Fee · Zero Commission</span>
            </div>
            <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[#0F233C]">
              Post a Product in 3 Simple Steps
            </h1>
            <p className="mt-1 text-sm text-[#64748B]">
              List industrial machinery, scrap metals, components, or export materials for domestic and global buyers.
            </p>
          </div>
          <Link
            to="/bulk-upload"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F233C] hover:border-[#1E4FD6] hover:text-[#1E4FD6] shrink-0"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#1E4FD6]" />
            <span>Bulk Excel Upload</span>
          </Link>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-sm sm:p-8">
          <ProductPostingWizard
            onSaved={(saved, status) => {
              if (status === 'draft') {
                navigate(
                  user?.role === 'both'
                    ? '/dashboard/both?mode=seller&tab=my_listings'
                    : '/dashboard/seller?tab=my_listings'
                );
              } else {
                navigate(`/listing/${saved.id}`);
              }
            }}
          />
        </div>
      </div>
    </div>
  );
};
