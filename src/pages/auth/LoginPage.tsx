import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useMarketplace } from '../../context/MarketplaceContext';
import { authService } from '../../services/authService';
import { UserRole } from '../../types';
import { BrandLogo } from '../../components/common/BrandLogo';
import { canAccessDashboardPath, getDashboardPath } from '../../utils/rbac';
import { formatAppErrorMessage } from '../../firebase';

const PORTAL_OPTIONS: {
  role: UserRole;
  label: string;
  description: string;
}[] = [
  {
    role: 'buyer',
    label: 'Buyer',
    description: 'Procurement, RFQs, saved products & seller enquiries',
  },
  {
    role: 'seller',
    label: 'Seller',
    description: 'Post industrial products, quotations & auction submissions',
  },
  {
    role: 'both',
    label: 'Buyer + Seller',
    description: 'Combined procurement and inventory selling workspace',
  },
  {
    role: 'admin',
    label: 'Admin',
    description: 'Platform governance, KYC approvals & catalogue moderation',
  },
];

export const LoginPage: React.FC = () => {
  const { login, signInWithGoogle, profileSyncError } = useAuth();
  const { ensureWatchlistItem } = useMarketplace();
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = location.state as {
    from?: string;
    pendingWishlistId?: string;
  } | null;
  const from = locationState?.from;
  const pendingWishlistId = locationState?.pendingWishlistId;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [selectedPortalRole, setSelectedPortalRole] = useState<UserRole>('buyer');
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [loading, setLoading] = useState(false);

  // Firebase Password Reset State
  const [forgotMode, setForgotMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');

  const completeAuthenticatedRedirect = async (loggedUser: { role: UserRole }) => {
    if (pendingWishlistId) {
      try {
        await ensureWatchlistItem(pendingWishlistId);
      } catch {
        // Non-fatal
      }
    }
    const targetPath =
      from && (from === '/saved' || !from.startsWith('/dashboard') || canAccessDashboardPath(loggedUser.role, from))
        ? from
        : getDashboardPath(loggedUser.role);
    navigate(targetPath, { replace: true });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    const cleanEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid corporate email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      const preferred =
        selectedPortalRole === 'seller' || selectedPortalRole === 'both'
          ? selectedPortalRole
          : 'buyer';
      const loggedUser = await login({ email: cleanEmail, password, role: preferred });
      await completeAuthenticatedRedirect(loggedUser);
    } catch (err) {
      setError(formatAppErrorMessage(err, 'Invalid email or password.'));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setSuccessMsg('');
    setLoading(true);
    try {
      const preferred =
        selectedPortalRole === 'seller' || selectedPortalRole === 'both'
          ? selectedPortalRole
          : 'buyer';
      const loggedUser = await signInWithGoogle(preferred);
      await completeAuthenticatedRedirect(loggedUser);
    } catch (err) {
      const rawMsg = (err as { message?: string }).message || '';
      if (!rawMsg.includes('popup-closed-by-user') && !rawMsg.includes('cancelled-popup-request')) {
        setError(formatAppErrorMessage(err, 'Google Sign-In could not be completed. Please try again.'));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSendPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    const targetEmail = (resetEmail || email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      setError('Enter the registered corporate email address to reset your password.');
      return;
    }
    setLoading(true);
    try {
      const res = await authService.forgotPassword(targetEmail);
      setSuccessMsg(res.message);
    } catch (err) {
      setError(formatAppErrorMessage(err, 'Could not send password reset email.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#F4F6F9] py-10 sm:py-12">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Panel: Firebase Sign In or Password Reset */}
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:p-8 lg:col-span-7">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-4">
              <BrandLogo variant="light" showTagline />
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Persistent Cloud Auth</span>
              </span>
            </div>

            {!forgotMode ? (
              <>
                <h1 className="font-display text-2xl font-extrabold text-[#0F233C]">
                  Sign In to GLOBAL E-MARKETPLACE
                </h1>
                <p className="mt-1.5 text-sm text-[#64748B]">
                  Access your Buyer Procurement Portal, Seller Ad Desk, Dual Trade Workspace, or Admin Console.
                </p>

                {(error || profileSyncError) && (
                  <div
                    role="alert"
                    className="mt-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{error || profileSyncError}</span>
                  </div>
                )}

                {successMsg && (
                  <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{successMsg}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
                  <div>
                    <label className="block text-xs font-semibold text-[#0F233C]">
                      Select Workspace Role
                    </label>
                    <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {PORTAL_OPTIONS.map((opt) => (
                        <button
                          key={opt.role}
                          type="button"
                          onClick={() => {
                            setSelectedPortalRole(opt.role);
                            setError('');
                          }}
                          className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                            selectedPortalRole === opt.role
                              ? 'border-[#0F233C] bg-[#0F233C] text-white'
                              : 'border-[#E2E8F0] bg-[#F4F6F9] text-[#0F172A] hover:bg-white hover:border-[#1E4FD6]/40'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="login-email"
                      className="block text-xs font-semibold text-[#0F233C]"
                    >
                      Corporate Email Address *
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="login-password"
                        className="block text-xs font-semibold text-[#0F233C]"
                      >
                        Password *
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setError('');
                          setSuccessMsg('');
                          setResetEmail(email);
                          setForgotMode(true);
                        }}
                        className="text-xs font-semibold text-[#1E4FD6] hover:underline"
                      >
                        Forgot Password?
                      </button>
                    </div>
                    <div className="relative mt-1.5">
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter account password"
                        className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] pl-3 pr-10 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#64748B] hover:text-[#0F233C]"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#1E4FD6] text-sm font-semibold text-white transition-colors hover:bg-[#183FA8] disabled:opacity-60"
                  >
                    <span>{loading ? 'Verifying Credentials...' : 'Sign In to Workspace'}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>

                  <div className="relative my-3 flex items-center">
                    <div className="flex-grow border-t border-[#E2E8F0]" />
                    <span className="mx-3 shrink-0 text-[11px] font-medium text-[#64748B]">
                      or continue with Google
                    </span>
                    <div className="flex-grow border-t border-[#E2E8F0]" />
                  </div>

                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleGoogleSignIn}
                    className="flex h-11 w-full items-center justify-center gap-2.5 rounded-lg border border-[#CBD5E1] bg-white text-sm font-semibold text-[#0F233C] transition-colors hover:border-[#091729] hover:bg-[#F8FAFC] disabled:opacity-60"
                  >
                    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.14H1.02v3.14C3.05 21.2 7.21 24 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.03 14.03a7.17 7.17 0 0 1 0-4.06V6.83H1.02a12 12 0 0 0 0 10.34l4.01-3.14Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.79 0 3.4.62 4.67 1.82l3.5-3.5C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.8 1.02 6.83l4.01 3.14C6.01 6.94 8.76 4.75 12 4.75Z"
                      />
                    </svg>
                    <span>Continue with Google</span>
                  </button>
                </form>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-4 text-xs text-[#64748B]">
                  <span>New industrial buyer or seller?</span>
                  <Link
                    to="/register"
                    state={locationState || undefined}
                    className="font-semibold text-[#1E4FD6] hover:underline"
                  >
                    Create Free Business Account →
                  </Link>
                </div>
              </>
            ) : (
              <div>
                <button
                  type="button"
                  onClick={() => {
                    setForgotMode(false);
                    setError('');
                    setSuccessMsg('');
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E4FD6] hover:underline"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back to Sign In</span>
                </button>

                <div className="mt-3 flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#1E4FD6]">
                    <KeyRound className="h-4 w-4" />
                  </div>
                  <div>
                    <h1 className="font-display text-xl font-extrabold text-[#0F233C]">
                      Reset Account Password
                    </h1>
                    <p className="text-xs text-[#64748B]">
                      Enter your registered email address to receive a secure password reset link.
                    </p>
                  </div>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="mt-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                {successMsg && (
                  <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{successMsg}</span>
                  </div>
                )}

                <form onSubmit={handleSendPasswordReset} className="mt-5 space-y-4">
                  <div>
                    <label
                      htmlFor="reset-email"
                      className="block text-xs font-semibold text-[#0F233C]"
                    >
                      Registered Corporate Email *
                    </label>
                    <input
                      id="reset-email"
                      type="email"
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#1E4FD6] text-sm font-semibold text-white hover:bg-[#183FA8] disabled:opacity-60"
                  >
                    <span>{loading ? 'Sending Reset Link...' : 'Send Password Reset Email'}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>
              </div>
            )}
          </div>

          {/* Right Panel: Enterprise Role Isolation & Admin Access Guide */}
          <div className="rounded-xl border border-[#0B1B30] bg-[#0F233C] p-6 text-white shadow-xs sm:p-7 lg:col-span-5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#60A5FA]">
              <ShieldCheck className="h-4 w-4" />
              <span>Role-Isolated Business Portals</span>
            </div>
            <h2 className="mt-2 font-display text-lg font-bold text-white">
              Enterprise Access &amp; Security
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              Your credentials and role permissions are persisted securely in Firebase Authentication and Cloud Firestore across refreshes and deployments.
            </p>

            <div className="mt-5 space-y-2.5">
              {PORTAL_OPTIONS.map((item) => (
                <div
                  key={item.role}
                  className="rounded-lg border border-white/15 bg-[#152D4B] p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-white">{item.label} Portal</p>
                    <Building2 className="h-4 w-4 shrink-0 text-[#60A5FA]" />
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-5 rounded-lg border border-white/15 bg-[#102946] p-3.5 text-xs text-slate-300">
              <div className="flex items-center gap-2 font-semibold text-[#FBBF24]">
                <Lock className="h-3.5 w-3.5 shrink-0" />
                <span>Admin Console Access</span>
              </div>
              <p className="mt-1.5 leading-relaxed">
                Authorized administrators sign in via Email/Password or Google Sign-In using an account whose Firebase UID is explicitly provisioned for Super Admin or staff access to manage <span className="font-mono text-white">/dashboard/admin</span>.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
