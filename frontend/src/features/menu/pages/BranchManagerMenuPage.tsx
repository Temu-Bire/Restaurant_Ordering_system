import PageHeader from "../../../shared/components/layout/PageHeader";
import MenuManagementPage from "./MenuManagementPage";

export default function BranchManagerMenuPage() {
  return (
    <>
      <PageHeader
        title="Menu Management"
        description="Manage categories, dishes, and branch-specific availability"
      />
      <MenuManagementPage />
    </>
  );
}