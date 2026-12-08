import { useContext } from "react";
import { BranchContext, type BranchContextValue } from "../context/BranchContext";

const FALLBACK_CONTEXT: BranchContextValue = {
  branches: [],
  selectedBranchId: null,
  selectedBranch: null,
  setSelectedBranchId: () => undefined,
  canSwitchBranch: true,
  loading: false,
  refreshBranches: async () => undefined,
};

export function useBranch(): BranchContextValue {
  return useContext(BranchContext) ?? FALLBACK_CONTEXT;
}
