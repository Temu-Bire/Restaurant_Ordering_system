import PageHeader from "../../../shared/components/layout/PageHeader";
import StaffAvailabilityControls from "../../menu/components/StaffAvailabilityControls";
import StaffDishFeedbackCard from "../../reviews/components/StaffDishFeedbackCard";

export default function ChefMenuPage() {
  return (
    <>
      <PageHeader
        title="Menu & Availability"
        description="Mark dishes as Available or Unavailable in real-time"
      />
      <StaffAvailabilityControls fulfillmentType="PREPARED" />
      <StaffDishFeedbackCard />
    </>
  );
}
