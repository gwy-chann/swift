/**
 * Authoritative Type Definitions & Domain Contracts for the User Manual System (SIAA-115)
 */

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

/**
 * Pure evaluator determining the destination manual route based on role & staff role.
 */
export function resolveManualRouteForRole(
  role?: string | null,
  staffRole?: string | null
): string {
  const normalizedRole = role?.toLowerCase();
  const normalizedStaff = staffRole?.toLowerCase();

  if (normalizedRole === "admin" || normalizedStaff === "admin") {
    return "/admin/manual";
  }

  if (normalizedStaff === "cashier") {
    return "/staff/manual?role=cashier";
  }

  if (normalizedStaff === "mechanic") {
    return "/staff/manual?role=mechanic";
  }

  if (normalizedStaff === "inventory_clerk" || normalizedStaff === "inventory") {
    return "/staff/manual?role=inventory";
  }

  // Fallback to role hub
  return "/staff/manual";
}

/**
 * Filters manual procedures by search keyword across title, summary, steps, and tags.
 */
export function searchManualProcedures(
  procedures: ManualProcedure[],
  query: string
): ManualProcedure[] {
  const clean = query.trim().toLowerCase();
  if (!clean) return procedures;

  return procedures.filter((p) => {
    if (p.title.toLowerCase().includes(clean)) return true;
    if (p.summary.toLowerCase().includes(clean)) return true;
    if (p.tags.some((t) => t.toLowerCase().includes(clean))) return true;
    if (
      p.steps.some(
        (s) =>
          s.instruction.toLowerCase().includes(clean) ||
          (s.detail && s.detail.toLowerCase().includes(clean))
      )
    ) {
      return true;
    }
    if (
      p.alerts?.some(
        (a) =>
          a.message.toLowerCase().includes(clean) ||
          (a.title && a.title.toLowerCase().includes(clean))
      )
    ) {
      return true;
    }
    return false;
  });
}

/**
 * Filters FAQs by search keyword across question and answer.
 */
export function searchManualFaqs(faqs: FaqItem[], query: string): FaqItem[] {
  const clean = query.trim().toLowerCase();
  if (!clean) return faqs;

  return faqs.filter((faq) => {
    return (
      faq.question.toLowerCase().includes(clean) ||
      faq.answer.toLowerCase().includes(clean)
    );
  });
}
