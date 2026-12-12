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
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useMarketplace } from '../../context/MarketplaceContext';
import { authService } from '../../services/authService';
import { UserRole } from '../../types';
import { BrandLogo } from '../../components/common/BrandLogo';
import { canAccessDashboardPath, getDashboardPath } from '../../utils/rbac';

const TEST_ACCOUNTS: {
  role: UserRole;
  title: string;
  org: string;
  email: string;
  seedPass: string;
}[] = [
  {
    role: 'buyer',
    title: 'Buyer Account',
    org: 'Apex Auto Forgings Ltd. (Pune)',
    email: 'buyer@globaleauctions.in',
    seedPass: 'Global@2026',
  },
  {
    role: 'seller',
    title: 'Seller Account',
    org: 'Bharat Precision Components Pvt. Ltd.',
    email: 'seller@globaleauctions.in',
    seedPass: 'Global@2026',
  },
  {
    role: 'both',
    title: 'Buyer + Seller Account',
    org: 'Deccan Alloy & Engineering Traders Pvt. Ltd.',
    email: 'both@globaleauctions.in',
    seedPass: 'Global@2026',
  },
  {
    role: 'admin',
    title: 'Admin Console',
    org: 'GLOBAL E-MARKETPLACE Operations',
    email: 'admin@globaleauctions.in',
    seedPass: 'Global@2026',
  },
];

const STAFF_ACCOUNTS: { role: UserRole; label: string; email: string; seedPass: string }[] = [
  { role: 'manager', label: 'Operations Manager', email: 'manager@globaleauctions.in', seedPass: 'Global@2026' },
  { role: 'catalogue_manager', label: 'Catalogue Manager', email: 'catalogue@globaleauctions.in', seedPass: 'Global@2026' },
  { role: 'auction_manager', label: 'Auction Manager', email: 'auction@globaleauctions.in', seedPass: 'Global@2026' },
  { role: 'accounts_manager', label: 'Accounts Manager', email: 'accounts@globaleauctions.in', seedPass: 'Global@2026' },
  { role: 'support_staff', label: 'Support Staff', email: 'support@globaleauctions.in', seedPass: 'Global@2026' },
];

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const { toggleWatchlist } = useMarketplace();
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

  // Forgot Password State
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotStep, setForgotStep] = useState<'request' | 'reset'>('request');
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [resetCodeHint, setResetCodeHint] = useState('');

  const completeAuthenticatedRedirect = async (loggedUser: { role: UserRole }) => {
    if (pendingWishlistId) {
      try {
        const currentList = await authService.getWishlist();
        if (!currentList.includes(pendingWishlistId)) {
          await authService.toggleWishlist(pendingWishlistId);
          toggleWatchlist(pendingWishlistId);
        }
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
      const loggedUser = await login({ email: cleanEmail, password });
      await completeAuthenticatedRedirect(loggedUser);
    } catch (err) {
      setError((err as { message?: string }).message || 'Invalid email or password.');
    } finally {
      setLoading(false);
    }
  };

  const handleRealAccountSignIn = async (acct: {
    role: UserRole;
    email: string;
    seedPass: string;
  }) => {
    setError('');
    setSuccessMsg('');
    setForgotMode(false);
    setSelectedPortalRole(acct.role);
    setEmail(acct.email);
    setPassword(acct.seedPass);
    setLoading(true);
    try {
      const loggedUser = await login({ email: acct.email, password: acct.seedPass });
      await completeAuthenticatedRedirect(loggedUser);
    } catch (err) {
      setError(
        (err as { message?: string }).message ||
          'Authentication failed. If you updated this account password, enter the updated password.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleRequestResetCode = async (e: React.FormEvent) => {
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
      setResetEmail(targetEmail);
      setResetCodeHint(res.verificationCodeHint || '');
      if (res.verificationCodeHint) {
        setResetCode(res.verificationCodeHint);
      }
      setForgotStep('reset');
      setSuccessMsg(res.message);
    } catch (err) {
      setError(
        (err as { message?: string }).message || 'Could not start password reset for this email.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (!/^\d{6}$/.test(resetCode.trim())) {
      setError('Enter the 6-digit verification code.');
      return;
    }
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await authService.resetPassword({
        email: resetEmail.trim().toLowerCase(),
        resetCode: resetCode.trim(),
        newPassword,
      });
      setForgotMode(false);
      setForgotStep('request');
      setEmail(resetEmail.trim().toLowerCase());
      setPassword(newPassword);
      setResetCode('');
      setNewPassword('');
      setConfirmNewPassword('');
      setResetCodeHint('');
      setSuccessMsg(res.message);
    } catch (err) {
      setError(
        (err as { message?: string }).message || 'Verification failed. Please check your reset code.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#F4F6F9] py-10 sm:py-12">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Panel: Real Sign In or Forgot Password */}
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:p-8 lg:col-span-7">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-4">
              <BrandLogo variant="light" showTagline />
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Encrypted Session Auth</span>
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

                <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
                  <div>
                    <label className="block text-xs font-semibold text-[#0F233C]">
                      Portal Account Type
                    </label>
                    <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {TEST_ACCOUNTS.map((acct) => (
                        <button
                          key={acct.role}
                          type="button"
                          onClick={() => {
                            setSelectedPortalRole(acct.role);
                            setEmail(acct.email);
                            setPassword('');
                            setError('');
                          }}
                          className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                            selectedPortalRole === acct.role
                              ? 'border-[#0F233C] bg-[#0F233C] text-white'
                              : 'border-[#E2E8F0] bg-[#F4F6F9] text-[#0F172A] hover:bg-white hover:border-[#1E4FD6]/40'
                          }`}
                        >
                          {acct.title.replace(' Account', '').replace(' Console', '')}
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
                          setForgotStep('request');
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
                      {forgotStep === 'request'
                        ? 'Enter your registered email to receive a 6-digit reset verification code.'
                        : 'Enter the 6-digit verification code and choose a strong new password.'}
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

                {forgotStep === 'request' ? (
                  <form onSubmit={handleRequestResetCode} className="mt-5 space-y-4">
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
                      <span>{loading ? 'Sending Code...' : 'Send 6-Digit Reset Code'}</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleConfirmPasswordReset} className="mt-5 space-y-4">
                    {resetCodeHint && (
                      <div className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 text-xs text-[#0F233C]">
                        <span className="font-semibold">Verification Code: </span>
                        <span className="font-mono font-bold tracking-wider tabular-nums text-[#1E4FD6]">
                          {resetCodeHint}
                        </span>
                        <span className="ml-2 text-[#64748B]">(Valid 15 minutes)</span>
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="reset-code-input"
                        className="block text-xs font-semibold text-[#0F233C]"
                      >
                        6-Digit Verification Code *
                      </label>
                      <input
                        id="reset-code-input"
                        type="text"
                        maxLength={6}
                        value={resetCode}
                        onChange={(e) => setResetCode(e.target.value.replace(/\D/g, ''))}
                        placeholder="Enter 6-digit code"
                        className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 font-mono text-sm tracking-widest text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="reset-new-password"
                          className="block text-xs font-semibold text-[#0F233C]"
                        >
                          New Password (Min 6 chars) *
                        </label>
                        <input
                          id="reset-new-password"
                          type="password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="reset-confirm-password"
                          className="block text-xs font-semibold text-[#0F233C]"
                        >
                          Confirm New Password *
                        </label>
                        <input
                          id="reset-confirm-password"
                          type="password"
                          value={confirmNewPassword}
                          onChange={(e) => setConfirmNewPassword(e.target.value)}
                          className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 text-sm text-[#0F172A] focus:border-[#1E4FD6] focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="submit"
                        disabled={loading}
                        className="flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-[#1E4FD6] px-4 text-sm font-semibold text-white hover:bg-[#183FA8] disabled:opacity-60"
                      >
                        <span>{loading ? 'Updating Password...' : 'Update Password & Continue'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setForgotStep('request')}
                        className="h-10 rounded-lg border border-[#E2E8F0] bg-white px-3.5 text-xs font-semibold text-[#0F233C] hover:bg-[#F8FAFC]"
                      >
                        Resend Code
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>

          {/* Right Panel: Verified Portal Accounts (Authenticated via Real Login Endpoint) */}
          <div className="rounded-xl border border-[#0B1B30] bg-[#0F233C] p-6 text-white shadow-xs sm:p-7 lg:col-span-5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#60A5FA]">
              <ShieldCheck className="h-4 w-4" />
              <span>Role-Isolated Business Portals</span>
            </div>
            <h2 className="mt-2 font-display text-lg font-bold text-white">
              Verified Workspace Credentials
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              Select any pre-verified business portal below to authenticate using standard password verification and inspect its dedicated dashboard.
            </p>

            <div className="mt-5 space-y-2.5">
              {TEST_ACCOUNTS.map((item) => (
                <button
                  key={item.role}
                  type="button"
                  disabled={loading}
                  onClick={() => handleRealAccountSignIn(item)}
                  className="flex w-full items-center justify-between rounded-lg border border-white/15 bg-[#152D4B] p-3.5 text-left transition-colors hover:border-[#60A5FA] hover:bg-[#1B3A61] disabled:opacity-60"
                >
                  <div className="min-w-0 pr-2">
                    <p className="text-sm font-semibold text-white">{item.title}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-slate-300">
                      <Building2 className="h-3 w-3 shrink-0 text-[#60A5FA]" />
                      <span className="truncate">{item.org}</span>
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                      {item.email}
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-[#60A5FA]" />
                </button>
              ))}

              <div className="pt-2">
                <p className="mb-2 text-[11px] font-semibold text-slate-300">
                  Departmental Staff Access
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {STAFF_ACCOUNTS.map((staff) => (
                    <button
                      key={staff.role}
                      type="button"
                      disabled={loading}
                      onClick={() => handleRealAccountSignIn(staff)}
                      className="rounded-lg border border-white/15 bg-[#152D4B]/80 px-3 py-2 text-left text-xs font-semibold text-white transition-colors hover:border-[#60A5FA] hover:bg-[#1B3A61] disabled:opacity-60"
                    >
                      {staff.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
