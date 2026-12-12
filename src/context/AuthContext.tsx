import React, { createContext, useContext, useEffect, useState } from 'react';
import { User, UserRole } from '../types';
import { authService, LoginPayload, RegisterPayload } from '../services/authService';

interface AuthContextValue {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (payload: LoginPayload) => Promise<User>;
  register: (payload: RegisterPayload) => Promise<User>;
  switchDemoRole: (role: UserRole) => Promise<User>;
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
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    authService.getCurrentSession().then((saved) => {
      if (active) {
        setUser(saved);
        setIsLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const login = async (payload: LoginPayload): Promise<User> => {
    const res = await authService.login(payload);
    setUser(res.user);
    return res.user;
  };

  const register = async (payload: RegisterPayload): Promise<User> => {
    const res = await authService.register(payload);
    setUser(res.user);
    return res.user;
  };

  const switchDemoRole = async (role: UserRole): Promise<User> => {
    const res = await authService.demoSignIn(role);
    setUser(res.user);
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
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        isLoading,
        login,
        register,
        switchDemoRole,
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
