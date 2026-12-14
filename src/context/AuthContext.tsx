import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { User } from '../types';
import { authService, LoginPayload, RegisterPayload } from '../services/authService';
import { auth } from '../firebase';
import {
  hydrateUserFromFirestore,
  seedMarketplaceDefaultsIfNeeded,
} from '../services/firestoreCore';
import { isStaffRole } from '../utils/rbac';

interface AuthContextValue {
  user: User | null;
  firebaseUser: FirebaseUser | null;
  authReady: boolean;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (payload: LoginPayload) => Promise<User>;
  register: (payload: RegisterPayload) => Promise<User>;
  signInWithGoogle: (preferredRole?: 'buyer' | 'seller' | 'both') => Promise<User>;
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

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!active) return;
      setFirebaseUser(fbUser);

      if (!fbUser) {
        setUser(null);
        setAuthReady(true);
        setIsLoading(false);
        return;
      }

      try {
        const hydrated = await hydrateUserFromFirestore(fbUser.uid, fbUser);
        if (!active) return;
        if (hydrated && hydrated.status === 'suspended') {
          await authService.logout();
          setUser(null);
          setFirebaseUser(null);
        } else {
          if (hydrated && isStaffRole(hydrated.role)) {
            await seedMarketplaceDefaultsIfNeeded().catch((err) => {
              console.warn('Could not verify/seed marketplace defaults:', err);
            });
          }
          if (!active) return;
          setUser(hydrated);
        }
      } catch (err) {
        console.error('Failed to hydrate authenticated user profile:', err);
        if (active) {
          setUser(null);
        }
      } finally {
        if (active) {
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
    setUser(res.user);
    setFirebaseUser(auth.currentUser);
    return res.user;
  };

  const register = async (payload: RegisterPayload): Promise<User> => {
    const res = await authService.register(payload);
    setUser(res.user);
    setFirebaseUser(auth.currentUser);
    return res.user;
  };

  const signInWithGoogle = async (
    preferredRole: 'buyer' | 'seller' | 'both' = 'buyer'
  ): Promise<User> => {
    const res = await authService.loginWithGoogle(preferredRole);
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
    await authService.logout();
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
