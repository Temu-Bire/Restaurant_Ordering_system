import { Role } from '@app/contracts/roles.js';

export interface PublicUser {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  address: string | null;
  avatarUrl: string | null;
  role: Role;
  globalRole: Role;
  isActive: boolean;
}

export function toPublicUser(user: any): PublicUser {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    address: user.address ?? null,
    avatarUrl: user.avatarUrl ?? null,
    role: user.globalRole,
    globalRole: user.globalRole,
    isActive: user.isActive,
  };
}
