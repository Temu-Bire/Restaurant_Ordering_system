import { api } from "../../../lib/apiClient";
import type { Session } from "../../../lib/session";
import { Role, type User } from "../../../shared/types/user";

export interface RegisterInput {
  name: string;
  phone: string;
  email: string;
  password: string;
}

interface ApiUser {
  id: string | number;
  fullName?: string;
  name?: string;
  email: string;
  role: string;
  isActive?: boolean;
  avatarUrl?: string | null;
  branchId?: string | null;
  branchMemberships?: Array<{ branchId: string; role: string; isDefault: boolean }>;
}

interface LoginResponse {
  accessToken: string;
  user: ApiUser;
}

export function toUser(u: ApiUser): User {
  const role = u.role.toUpperCase() as Role;

  if (!Object.values(Role).includes(role)) {
    throw new Error(`Unknown role from server: ${u.role}`);
  }

  return {
    id: String(u.id),
    name: u.fullName ?? u.name ?? u.email,
    email: u.email,
    role,
    active: u.isActive ?? true,
    avatarUrl: u.avatarUrl ?? null,
    branchId: u.branchId ?? null,
    branchMemberships: u.branchMemberships?.map((m) => ({
      branchId: m.branchId,
      role: m.role.toUpperCase() as Role,
      isDefault: m.isDefault,
    })),
  };
}

export async function login(email: string, password: string): Promise<Session> {
  const res = await api.identity.post<LoginResponse>(
    "/auth/login",
    { email: email.trim(), password },
    { auth: false }
  );

  return { token: res.accessToken, user: toUser(res.user) };
}

export async function register(input: RegisterInput): Promise<void> {
  await api.identity.post(
    "/auth/register",
    {
      fullName: input.name,
      phone: input.phone,
      email: input.email,
      password: input.password,
    },
    { auth: false }
  );
}

export async function logout(): Promise<void> {
  try {
    await api.identity.post("/auth/logout");
  } catch {
    /* ignore */
  }
}