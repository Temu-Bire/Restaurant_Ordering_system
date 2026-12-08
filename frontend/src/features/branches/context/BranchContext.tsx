import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "../../auth/hooks/useAuth";
import { Role } from "../../../shared/types/user";
import { listBranches } from "../api/branchesApi";
import type { Branch } from "../types";

const BRANCH_STORAGE_KEY = "restrogo-selected-branch-id";

export interface BranchContextValue {
  branches: Branch[];
  selectedBranchId: string | null;
  selectedBranch: Branch | null;
  setSelectedBranchId: (branchId: string | null) => void;
  canSwitchBranch: boolean;
  loading: boolean;
  refreshBranches: () => Promise<void>;
}

export const BranchContext = createContext<BranchContextValue | null>(null);

export function BranchProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [storedBranchId, setStoredBranchId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(BRANCH_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);

  const userAssignedBranchId = useMemo(() => {
    if (!user) return null;
    if (user.branchId) return user.branchId;
    const defaultMembership =
      user.branchMemberships?.find((m) => m.isDefault) ??
      user.branchMemberships?.[0];
    return defaultMembership?.branchId ?? null;
  }, [user]);

  const canSwitchBranch = useMemo(() => {
    if (!user) return true;
    return (
      user.role === Role.CUSTOMER ||
      user.role === Role.SUPER_ADMIN ||
      user.role === Role.HQ_MANAGER
    );
  }, [user]);

  const refreshBranches = useCallback(async () => {
    try {
      setLoading(true);
      const res = await listBranches({ isActive: true, limit: 100 });
      setBranches(res.data ?? []);
    } catch {
      setBranches([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshBranches();
  }, [refreshBranches]);

  const setSelectedBranchId = useCallback((branchId: string | null) => {
    setStoredBranchId(branchId);
    try {
      if (branchId) {
        localStorage.setItem(BRANCH_STORAGE_KEY, branchId);
      } else {
        localStorage.removeItem(BRANCH_STORAGE_KEY);
      }
    } catch {
      /* ignore storage errors */
    }
  }, []);

  const selectedBranchId = useMemo(() => {
    if (!canSwitchBranch && userAssignedBranchId) {
      return userAssignedBranchId;
    }
    if (
      storedBranchId &&
      branches.some((b) => b.id === storedBranchId)
    ) {
      return storedBranchId;
    }
    if (userAssignedBranchId) {
      return userAssignedBranchId;
    }
    return branches[0]?.id ?? null;
  }, [canSwitchBranch, userAssignedBranchId, storedBranchId, branches]);

  const selectedBranch = useMemo(
    () => branches.find((b) => b.id === selectedBranchId) ?? null,
    [branches, selectedBranchId]
  );

  const value = useMemo<BranchContextValue>(
    () => ({
      branches,
      selectedBranchId,
      selectedBranch,
      setSelectedBranchId,
      canSwitchBranch,
      loading,
      refreshBranches,
    }),
    [
      branches,
      selectedBranchId,
      selectedBranch,
      setSelectedBranchId,
      canSwitchBranch,
      loading,
      refreshBranches,
    ]
  );

  return (
    <BranchContext.Provider value={value}>{children}</BranchContext.Provider>
  );
}
