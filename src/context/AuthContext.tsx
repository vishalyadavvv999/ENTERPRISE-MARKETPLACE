import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { User } from '../types';
import { authService, LoginPayload, RegisterPayload } from '../services/authService';
import { auth, formatAppErrorMessage } from '../firebase';
import {
  type EnsureUserProfileInput,
  hydrateUserFromFirestore,
  seedMarketplaceDefaultsIfNeeded,
} from '../services/firestoreCore';
import { clearMediaResolverCache } from '../services/mediaResolver';
import { waitForActiveAuthFlow } from '../utils/authSyncCoordinator';
import { isStaffRole } from '../utils/rbac';

interface AuthContextValue {
  user: User | null;
  firebaseUser: FirebaseUser | null;
  authReady: boolean;
  isAuthenticated: boolean;
  isLoading: boolean;
  profileSyncError: string | null;
  login: (payload: LoginPayload) => Promise<User>;
  register: (payload: RegisterPayload) => Promise<User>;
  signInWithGoogle: (
    preferredRole?: 'buyer' | 'seller' | 'both',
    optionalProfile?: Partial<EnsureUserProfileInput>
  ) => Promise<User>;
  updateProfile: (updates: Partial<User>) => Promise<User | null>;
  updateBankAccount: (payload: {
    accountHolderName: string;
    bankName: string;
    accountNumber?: string;
    ifscCode: string;
    branchName?: string;
    accountType: 'current' | 'savings';
    upiId?: string;
  }) => Promise<User | null>;
  refreshProfile: () => Promise<User | null>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [profileSyncError, setProfileSyncError] = useState<string | null>(null);
  const lastUidRef = useRef<string | null | undefined>(undefined);
  const syncSeqRef = useRef(0);

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!active) return;
      const seq = ++syncSeqRef.current;
      const isCurrentCallback = () =>
        active && seq === syncSeqRef.current && (auth.currentUser?.uid || null) === (fbUser?.uid || null);

      const nextUid = fbUser?.uid || null;
      if (lastUidRef.current !== undefined && lastUidRef.current !== nextUid) {
        clearMediaResolverCache();
      }
      lastUidRef.current = nextUid;
      setFirebaseUser(fbUser);

      if (!fbUser) {
        setUser(null);
        setProfileSyncError(null);
        setAuthReady(true);
        setIsLoading(false);
        return;
      }

      // Wait for explicit register/login/Google sign-in flows to finish persisting users/{uid}
      await waitForActiveAuthFlow();
      if (!isCurrentCallback()) return;

      const loadHydrated = async (): Promise<User | null> => {
        try {
          return await hydrateUserFromFirestore(fbUser.uid, fbUser);
        } catch (firstErr) {
          await new Promise((resolve) => setTimeout(resolve, 400));
          if (!isCurrentCallback()) throw firstErr;
          return hydrateUserFromFirestore(fbUser.uid, fbUser);
        }
      };

      try {
        const hydrated = await loadHydrated();
        if (!isCurrentCallback()) return;
        if (hydrated && hydrated.status === 'suspended') {
          await authService.logout(hydrated);
          clearMediaResolverCache();
          setUser(null);
          setFirebaseUser(null);
          setProfileSyncError(null);
        } else {
          if (hydrated && isStaffRole(hydrated.role)) {
            await seedMarketplaceDefaultsIfNeeded().catch((err) => {
              console.warn('Could not verify/seed marketplace defaults:', err);
            });
          }
          if (!isCurrentCallback()) return;
          setUser(hydrated);
          setProfileSyncError(
            hydrated ? null : 'Your account profile could not be synced. Please sign in again.'
          );
        }
      } catch (err) {
        console.error('Failed to hydrate authenticated user profile:', err);
        if (isCurrentCallback()) {
          setUser(null);
          setProfileSyncError(
            formatAppErrorMessage(
              err,
              'Unable to synchronize your business profile with the database. Please try signing in again.'
            )
          );
        }
      } finally {
        if (active && seq === syncSeqRef.current) {
          setAuthReady(true);
          setIsLoading(false);
        }
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const login = async (payload: LoginPayload): Promise<User> => {
    const res = await authService.login(payload);
    setProfileSyncError(null);
    setUser(res.user);
    setFirebaseUser(auth.currentUser);
    return res.user;
  };

  const register = async (payload: RegisterPayload): Promise<User> => {
    const res = await authService.register(payload);
    setProfileSyncError(null);
    setUser(res.user);
    setFirebaseUser(auth.currentUser);
    return res.user;
  };

  const signInWithGoogle = async (
    preferredRole: 'buyer' | 'seller' | 'both' = 'buyer',
    optionalProfile?: Partial<EnsureUserProfileInput>
  ): Promise<User> => {
    const res = await authService.loginWithGoogle(preferredRole, optionalProfile);
    setProfileSyncError(null);
    setUser(res.user);
    setFirebaseUser(auth.currentUser);
    return res.user;
  };

  const updateProfile = async (updates: Partial<User>): Promise<User | null> => {
    if (!user) return null;
    const updated = await authService.updateProfile(updates);
    setUser(updated);
    return updated;
  };

  const updateBankAccount = async (payload: {
    accountHolderName: string;
    bankName: string;
    accountNumber?: string;
    ifscCode: string;
    branchName?: string;
    accountType: 'current' | 'savings';
    upiId?: string;
  }): Promise<User | null> => {
    if (!user) return null;
    const updated = await authService.updateBankAccount(payload);
    setUser(updated);
    return updated;
  };

  const refreshProfile = async (): Promise<User | null> => {
    const saved = await authService.getCurrentSession();
    setUser(saved);
    return saved;
  };

  const logout = async (): Promise<void> => {
    await authService.logout(user);
    clearMediaResolverCache();
    setUser(null);
    setFirebaseUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        firebaseUser,
        authReady,
        isAuthenticated: Boolean(user),
        isLoading,
        profileSyncError,
        login,
        register,
        signInWithGoogle,
        updateProfile,
        updateBankAccount,
        refreshProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
