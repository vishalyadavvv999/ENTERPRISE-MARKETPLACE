import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { BulkUploadTool } from '../../components/seller/BulkUploadTool';
import { getDashboardPath, hasPermission, isStaffRole, ROLE_LABELS } from '../../utils/rbac';

export const BulkUploadPage: React.FC = () => {
  const { isAuthenticated, user } = useAuth();

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] py-16">
        <div className="mx-auto max-w-xl px-4">
          <div className="rounded-xl border border-[#E5EAF0] bg-white p-8 text-center shadow-xs">
            <h1 className="font-display text-2xl font-bold text-[#10243A]">
              Bulk Product Uploader — Free Launch Access
            </h1>
            <p className="mt-2 text-sm text-[#667085]">
              Sign in or create a free Seller or Buyer + Seller account to import up to 100
              machinery or scrap listings via Excel/CSV at once.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                to="/login"
                state={{ from: '/bulk-upload' }}
                className="rounded-lg bg-[#2457C5] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1D46A3]"
              >
                Sign In to Bulk Upload
              </Link>
              <Link
                to="/register"
                className="rounded-lg border border-[#E5EAF0] bg-white px-5 py-2.5 text-sm font-semibold text-[#172B43] hover:bg-[#F5F7FA]"
              >
                Free Business Registration
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const canBulkUpload = Boolean(
    user &&
      (user.role === 'seller' ||
        user.role === 'both' ||
        user.role === 'admin' ||
        (isStaffRole(user.role) && hasPermission(user, 'moderate_listings')))
  );
  const portalPath = getDashboardPath(user?.role);

  if (!canBulkUpload) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] py-16">
        <div className="mx-auto max-w-xl px-4">
          <div className="rounded-xl border border-[#E5EAF0] bg-white p-8 text-center shadow-xs">
            <p className="font-mono text-xs font-bold uppercase text-[#2457C5]">
              {user ? ROLE_LABELS[user.role] : 'Account'} Role Restriction
            </p>
            <h1 className="mt-2 font-display text-2xl font-bold text-[#10243A]">
              Seller Account Required for Bulk Import
            </h1>
            <p className="mt-2 text-sm text-[#667085]">
              {user?.role === 'buyer'
                ? 'Buyer-only profiles cannot publish marketplace listings in bulk. Please use a Seller or Buyer + Seller account.'
                : 'This staff profile does not have listing moderation permissions for bulk listing import.'}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                to={portalPath}
                className="rounded-lg bg-[#10243A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#2457C5]"
              >
                Return to My Portal
              </Link>
              <Link
                to="/marketplace"
                className="rounded-lg border border-[#E5EAF0] bg-white px-5 py-2.5 text-sm font-semibold text-[#172B43] hover:bg-[#F5F7FA]"
              >
                Browse Marketplace
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const portalLabel = isStaffRole(user?.role)
    ? 'Open Admin Console'
    : user?.role === 'both'
    ? 'Open My Portal'
    : 'Open Seller Console';

  return (
    <div className="min-h-screen bg-[#F5F7FA] py-10">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-[#E5EAF0] pb-5">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              <span>100% FREE BULK LISTING IMPORT · Up to 100 Rows Per Sheet</span>
            </div>
            <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[#10243A]">
              Bulk Inventory Spreadsheet Importer
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/post-ad"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EAF0] bg-white px-4 py-2 text-xs font-semibold text-[#172B43] hover:border-[#2457C5]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Single Product Form</span>
            </Link>
            <Link
              to={portalPath}
              className="rounded-lg bg-[#10243A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1A3554]"
            >
              {portalLabel}
            </Link>
          </div>
        </div>

        <BulkUploadTool />
      </div>
    </div>
  );
};
