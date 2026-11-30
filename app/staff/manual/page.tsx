import React, { Suspense } from "react";
import { Metadata } from "next";
import { StaffManualView } from "@/components/manual/staff-manual-view";

export const metadata: Metadata = {
  title: "User Manual & Standard Operating Procedures | SWIFT Staff",
  description: "Standard operating procedures, onboarding checklists, and quick reference cheat-sheets for shop floor staff.",
};

export default function StaffManualPage() {
  return (
    <div id="view-staff-manual" className="animate-fadeIn w-full max-w-6xl mx-auto">
      <Suspense fallback={<div className="p-8 text-center text-text-muted">Loading user manual...</div>}>
        <StaffManualView />
      </Suspense>
    </div>
  );
}
