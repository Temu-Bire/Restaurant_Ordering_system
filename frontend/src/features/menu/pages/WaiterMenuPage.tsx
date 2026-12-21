import PageHeader from "../../../shared/components/layout/PageHeader";
import StaffAvailabilityControls from "../components/StaffAvailabilityControls";
import StaffDishFeedbackCard from "../../reviews/components/StaffDishFeedbackCard";

export default function WaiterMenuPage() {
  return (
    <>
      <PageHeader
        title="Menu & Availability"
        description="View available dishes for customer orders. Availability is updated by the chef."
      />
      <StaffAvailabilityControls readOnly />
      <StaffDishFeedbackCard />
    </>
  );
}