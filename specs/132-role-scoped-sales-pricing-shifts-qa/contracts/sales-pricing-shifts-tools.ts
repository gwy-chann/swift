/**
 * SIAA-132 Contracts: Role-Scoped Sales Transactions, Pricing Rules & Staff Shift Q&A
 *
 * Canonical input/output TypeScript contracts for the 7 read-only Gemini tools.
 */

export type ManilaDatePreset =
  | "today"
  | "yesterday"
  | "last_7_days"
  | "this_month"
  | "custom";

export interface GetSalesSummaryArgs extends Record<string, unknown> {
  preset?: ManilaDatePreset;
  startDate?: string;
  endDate?: string;
  paymentMethod?: string;
  pricingMode?: string;
}

export interface PaymentMethodSummaryRow {
  paymentMethod: string;
  transactionCount: number;
  totalDue: number;
  vatableSales: number;
  vatAmount: number;
  taxExemptSales: number;
}

export interface SalesSummaryResult {
  timezone: "Asia/Manila";
  range: {
    preset: ManilaDatePreset;
    startDateManila: string;
    endDateManila: string;
  };
  currency: "PHP";
  transactionCount: number;
  totals: {
    subtotal: number;
    discountAmount: number;
    totalDue: number;
    vatableSales: number;
    vatAmount: number;
    taxExemptSales: number;
  };
  byPaymentMethod: PaymentMethodSummaryRow[];
}

export interface GetPricingAndRateAuditLogsArgs extends Record<string, unknown> {
  logType?: "all" | "pricing_rules" | "service_rates";
  limit?: number;
}

export interface GetStaffShiftsArgs extends Record<string, unknown> {
  status?: "on_shift" | "on_break" | "clocked_out" | "all";
  preset?: ManilaDatePreset;
  startDate?: string;
  endDate?: string;
  staffName?: string;
  limit?: number;
}

export interface GetStaffDirectoryArgs extends Record<string, unknown> {
  role?: string;
  status?: string;
  limit?: number;
}

export interface GetReceiptDetailsArgs extends Record<string, unknown> {
  receiptNumber?: string;
  preset?: ManilaDatePreset;
  startDate?: string;
  endDate?: string;
  cashierName?: string;
  paymentMethod?: string;
  limit?: number;
}

export interface GetMyShiftsArgs extends Record<string, unknown> {
  preset?: ManilaDatePreset;
  startDate?: string;
  endDate?: string;
  limit?: number;
}

export const ADMIN_ONLY_SALES_PRICING_SHIFT_TOOL_NAMES = [
  "get_sales_summary",
  "get_pricing_rules",
  "get_pricing_and_rate_audit_logs",
  "get_staff_shifts",
  "get_staff_directory",
] as const;

export const CASHIER_SELF_SCOPED_TOOL_NAMES = [
  "get_receipt_details",
  "get_my_shifts",
] as const;
