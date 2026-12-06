import type { User } from "../shared/types/user";
import { Role } from "../shared/types/user";

export interface Session {
  user: User;
  token: string;
}

const KEY = "restrogo-session";

export const UNAUTHORIZED_EVENT = "auth:unauthorized";

export function readSession(): Session | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;

    const session = JSON.parse(raw) as Session;
    return session?.token && session?.user && Object.values(Role).includes(session.user.role as Role)
      ? session
      : null;
  } catch {
    return null;
  }
}

export const saveSession = (session: Session) =>
  localStorage.setItem(KEY, JSON.stringify(session));

export const clearSession = () => localStorage.removeItem(KEY);

export const getToken = () => readSession()?.token ?? null;

export function getUserRole(): Role | null {
  return readSession()?.user?.role ?? null;
}

export function getUserBranchId(): string | null {
  return readSession()?.user?.branchId ?? null;
}

export function getUserId(): string | null {
  return readSession()?.user?.id ?? null;
}