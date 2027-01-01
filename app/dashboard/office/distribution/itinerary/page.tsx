"use client";

import { ItineraryManagementView } from "@/components/itinerary/ItineraryManagementView";
import { BUSINESS_IDS, BUSINESS_NAMES } from "@/app/config/business-constants";

export default function DistributionRepItineraryPage() {
  return (
    <ItineraryManagementView
      businessId={BUSINESS_IDS.CHAMPIKA_DISTRIBUTION}
      portalLabel={BUSINESS_NAMES[BUSINESS_IDS.CHAMPIKA_DISTRIBUTION]}
    />
  );
}
