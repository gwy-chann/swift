# Data Models & Schema Design: SIAA-115 Dedicated User Manuals

**Feature**: SIAA-115 Dedicated Role-Specific User Manuals & Master Admin Manual  
**Status**: Ready for Implementation  

---

## 1. Domain Entities & Interfaces

```typescript
export type ManualRole = "cashier" | "mechanic" | "inventory" | "admin";

export type AlertVariant = "tip" | "important" | "caution";

export interface ManualAlert {
  type: AlertVariant;
  title?: string;
  message: string;
}

export interface ManualStep {
  stepNumber: number;
  instruction: string;
  actionVerb: "Click" | "Scan" | "Enter" | "Select" | "Review" | "Print" | "Verify" | "Count" | "Inspect";
  detail?: string;
}

export interface ManualProcedure {
  id: string;
  title: string;
  routePath?: string;
  routeLabel?: string;
  summary: string;
  steps: ManualStep[];
  alerts?: ManualAlert[];
  tags: string[];
}

export interface OnboardingTask {
  id: string;
  title: string;
  description: string;
  estimatedMinutes: number;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
  relatedProcedureId?: string;
}

export interface CheatSheetSection {
  id: string;
  heading: string;
  keyPoints: string[];
  alert?: string;
}

export interface RoleManualData {
  role: ManualRole;
  title: string;
  roleBadge: string;
  roleMission: string;
  quickstartSummary: string;
  cheatSheetTitle: string;
  onboardingTasks: OnboardingTask[];
  procedures: ManualProcedure[];
  faqs: FaqItem[];
  cheatSheetSections: CheatSheetSection[];
}
```

---

## 2. Admin Hub Composite Model

```typescript
export interface AdminMasterManualHub {
  activeTab: "admin" | "cashier" | "mechanic" | "inventory" | "all";
  searchQuery: string;
  adminGovernanceData: RoleManualData;
  staffManuals: Record<"cashier" | "mechanic" | "inventory", RoleManualData>;
}
```
