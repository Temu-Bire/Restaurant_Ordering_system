import PageHeader from "../../../shared/components/layout/PageHeader";
import MenuManagementPage from "./MenuManagementPage";

export default function HQManagerMenuPage() {
  return (
    <>
      <PageHeader
        title="Global Menu Management"
        description="Manage menu across all branches"
      />
      <MenuManagementPage />
    </>
  );
}