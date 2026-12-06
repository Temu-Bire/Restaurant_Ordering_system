import { createContext, useCallback, useEffect, useState, type ReactNode } from "react";

import {
  clearSession,
  readSession,
  saveSession,
  UNAUTHORIZED_EVENT,
  type Session,
} from "../../../lib/session";
import type { User, Role } from "../../../shared/types/user";
import * as authApi from "../api/authApi";
import type { RegisterInput } from "../api/authApi";
import { hasRole, isStaffRole, isAdminRole, isBranchManagerOrAbove } from "../../../shared/types/user";

interface AuthContextType {
  user: User | null;
  login: (email: string, password: string) => Promise<User>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => void;
  replaceUser: (user: User) => void;
  hasRole: (role: Role) => boolean;
  isStaff: () => boolean;
  isAdmin: () => boolean;
  isBranchManagerOrAbove: () => boolean;
}

export const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(readSession);

  useEffect(() => {
    const onUnauthorized = () => setSession(null);
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  async function login(email: string, password: string) {
    const next = await authApi.login(email, password);
    saveSession(next);
    setSession(next);
    return next.user;
  }

  function logout() {
    void authApi.logout();
    clearSession();
    setSession(null);
  }

  const replaceUser = useCallback((user: User) => {
    setSession((current) => {
      if (!current) return current;
      const next = { ...current, user };
      saveSession(next);
      return next;
    });
  }, []);

  const hasRoleFn = useCallback((requiredRole: Role) => {
    if (!session?.user) return false;
    return hasRole(session.user.role, requiredRole);
  }, [session]);

  const isStaffFn = useCallback(() => {
    if (!session?.user) return false;
    return isStaffRole(session.user.role);
  }, [session]);

  const isAdminFn = useCallback(() => {
    if (!session?.user) return false;
    return isAdminRole(session.user.role);
  }, [session]);

  const isBranchManagerOrAboveFn = useCallback(() => {
    if (!session?.user) return false;
    return isBranchManagerOrAbove(session.user.role);
  }, [session]);

  return (
    <AuthContext.Provider
      value={{
        user: session?.user ?? null,
        login,
        register: authApi.register,
        logout,
        replaceUser,
        hasRole: hasRoleFn,
        isStaff: isStaffFn,
        isAdmin: isAdminFn,
        isBranchManagerOrAbove: isBranchManagerOrAboveFn,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}