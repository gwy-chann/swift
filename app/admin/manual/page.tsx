import React from "react";
import { AdminMasterView } from "@/components/manual/admin-master-view";

export const metadata = {
  title: "User Manual & Staff Directory | SWIFT Admin",
  description: "Store administration governance procedures and supervisory staff user manuals.",
};

export default function AdminManualPage() {
  return (
    <div id="view-manual" className="animate-fadeIn">
      <AdminMasterView />
    </div>
  );
}
