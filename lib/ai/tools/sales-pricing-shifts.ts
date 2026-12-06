import { Type } from "@google/genai";
import {
  formatManilaTimestamp,
  MANILA_TIMEZONE,
  resolveManilaDateRange,
} from "../manila-time.ts";
import {
  ReadOnlyViolationError,
  registerReadOnlyTool,
  type ReadOnlyAiTool,
  type ReadOnlyToolContext,
} from "../tools.ts";

/**
 * SIAA-132: Role-Scoped Sales Transactions, Pricing Rules & Staff Shift Q&A Tools
 *
 * Admin-Only Tools (NEVER registered in Gemini's tool list for cashier):
 *  - get_sales_summary
 *  - get_pricing_rules
 *  - get_pricing_and_rate_audit_logs
 *  - get_staff_shifts
 *  - get_staff_directory (strictly excludes email / PIN / credentials)
 *
 * Self-Scoped Tools (cashier strictly filtered by server-side context.userId):
 *  - get_receipt_details (cashier: own cashierId only; admin: store-wide)
 *  - get_my_shifts (authenticated user's own profileId only)
 */

export const ADMIN_ONLY_SALES_PRICING_SHIFT_TOOLS = [
  "get_sales_summary",
  "get_pricing_rules",
  "get_pricing_and_rate_audit_logs",
  "get_staff_shifts",
  "get_staff_directory",
] as const;

export const SELF_SCOPED_SALES_SHIFT_TOOLS = [
  "get_receipt_details",
  "get_my_shifts",
] as const;

type TimestampInput = Date | string | null | undefined;

function toMoney(value: unknown): number {
  if (value === null || value === undefined) {
    return 0;
  }
  let num: number;
  if (typeof value === "number") {
    num = value;
  } else if (typeof value === "object") {
    num = Number(String(value));
  } else {
    num = Number(value);
  }
  if (!Number.isFinite(num)) {
    return 0;
  }
  return Math.round(num * 100) / 100;
}

function clampLimit(raw: unknown, fallback: number, max: number): number {
  const parsed = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return fallback;
  }
  return Math.min(Math.floor(parsed), max);
}

function cleanString(raw: unknown): string | undefined {
  if (typeof raw !== "string") {
    return undefined;
  }
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function requirePrisma(context: ReadOnlyToolContext) {
  if (!context.prisma) {
    throw new Error("Database connection is currently unavailable.");
  }
  return context.prisma;
}

function requireAuthenticatedUserId(context: ReadOnlyToolContext): string {
  const userId = context.userId?.trim();
  if (!userId) {
    throw new ReadOnlyViolationError(
      "Authenticated userId is required for self-scoped queries."
    );
  }
  return userId;
}

function serializeTransactionRecord(record: Record<string, unknown>) {
  const rawItems = Array.isArray(record.items)
    ? (record.items as Array<Record<string, unknown>>)
    : [];

  return {
    receiptNumber: String(record.receiptNumber ?? ""),
    cashierName: String(record.cashierName ?? ""),
    pricingMode: String(record.pricingMode ?? ""),
    subtotal: toMoney(record.subtotal),
    discountType: record.discountType ? String(record.discountType) : null,
    discountAmount: toMoney(record.discountAmount),
    totalDue: toMoney(record.totalDue),
    paymentMethod: String(record.paymentMethod ?? ""),
    vatableSales: toMoney(record.vatableSales),
    vatAmount: toMoney(record.vatAmount),
    taxExemptSales: toMoney(record.taxExemptSales),
    createdAt: formatManilaTimestamp(record.createdAt as TimestampInput),
    items: rawItems.map((item) => ({
      itemType: String(item.itemType ?? ""),
      itemSkuOrCode: String(item.itemSkuOrCode ?? ""),
      itemName: String(item.itemName ?? ""),
      unitPrice: toMoney(item.unitPrice),
      quantity: Number(item.quantity ?? 0),
      subtotal: toMoney(item.subtotal),
      bay: item.bay ? String(item.bay) : null,
      shelfLocation: item.shelfLocation ? String(item.shelfLocation) : null,
    })),
  };
}

function serializeShiftRecord(record: Record<string, unknown>) {
  return {
    staffName: String(record.staffName ?? ""),
    terminalId: String(record.terminalId ?? ""),
    clockIn: formatManilaTimestamp(record.clockIn as TimestampInput),
    clockOut: formatManilaTimestamp(record.clockOut as TimestampInput),
    durationSeconds: Number(record.durationSeconds ?? 0),
    breakDurationSeconds: Number(record.breakDurationSeconds ?? 0),
    status: String(record.status ?? ""),
  };
}

export const getSalesSummaryTool: ReadOnlyAiTool = {
  name: "get_sales_summary",
  description:
    "Admin-only read-only aggregation of POS sales transactions by payment method and VAT (vatableSales, vatAmount, taxExemptSales, totalDue) over an Asia/Manila date range.",
  accessMode: "read-only",
  allowedRoles: ["admin"],
  declaration: {
    name: "get_sales_summary",
    description:
      "Summarize store sales transactions by payment method and VAT over a Manila (UTC+8) date range (today, yesterday, last_7_days, this_month, or custom startDate/endDate).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        preset: {
          type: Type.STRING,
          description:
            "Date range preset in Asia/Manila time: 'today', 'yesterday', 'last_7_days', 'this_month', or 'custom'. Defaults to 'today'.",
        },
        startDate: {
          type: Type.STRING,
          description: "Optional start date (YYYY-MM-DD in Asia/Manila).",
        },
        endDate: {
          type: Type.STRING,
          description: "Optional end date (YYYY-MM-DD in Asia/Manila).",
        },
        paymentMethod: {
          type: Type.STRING,
          description: "Optional payment method filter (e.g., 'Cash', 'GCash').",
        },
        pricingMode: {
          type: Type.STRING,
          description: "Optional pricing mode filter (e.g., 'Retail', 'Wholesale').",
        },
      },
    },
  },
  execute: async (args, context) => {
    const prisma = requirePrisma(context);
    const range = resolveManilaDateRange({
      preset: args.preset,
      startDate: cleanString(args.startDate),
      endDate: cleanString(args.endDate),
    });

    const where: Record<string, unknown> = {
      createdAt: {
        gte: range.startUtc,
        lte: range.endUtc,
      },
    };

    const paymentMethod = cleanString(args.paymentMethod);
    if (paymentMethod) {
      where.paymentMethod = { equals: paymentMethod, mode: "insensitive" };
    }

    const pricingMode = cleanString(args.pricingMode);
    if (pricingMode) {
      where.pricingMode = { equals: pricingMode, mode: "insensitive" };
    }

    const aggregateResult = (await prisma.transaction?.aggregate?.({
      where,
      _count: { _all: true },
      _sum: {
        subtotal: true,
        discountAmount: true,
        totalDue: true,
        vatableSales: true,
        vatAmount: true,
        taxExemptSales: true,
      },
    })) as
      | {
          _count?: { _all?: number };
          _sum?: Record<string, unknown>;
        }
      | undefined;

    const groupedRows = (await prisma.transaction?.groupBy?.({
      by: ["paymentMethod"],
      where,
      _count: { _all: true },
      _sum: {
        totalDue: true,
        vatableSales: true,
        vatAmount: true,
        taxExemptSales: true,
      },
      orderBy: {
        paymentMethod: "asc",
      },
    })) as
      | Array<{
          paymentMethod?: string;
          _count?: { _all?: number };
          _sum?: Record<string, unknown>;
        }>
      | undefined;

    const totalsSum = aggregateResult?._sum ?? {};
    const byPaymentMethod = (groupedRows ?? []).map((row) => ({
      paymentMethod: String(row.paymentMethod ?? "Unknown"),
      transactionCount: Number(row._count?._all ?? 0),
      totalDue: toMoney(row._sum?.totalDue),
      vatableSales: toMoney(row._sum?.vatableSales),
      vatAmount: toMoney(row._sum?.vatAmount),
      taxExemptSales: toMoney(row._sum?.taxExemptSales),
    }));

    return {
      timezone: MANILA_TIMEZONE,
      range: {
        preset: range.preset,
        startDateManila: range.startDateManila,
        endDateManila: range.endDateManila,
      },
      currency: "PHP",
      transactionCount: Number(aggregateResult?._count?._all ?? 0),
      totals: {
        subtotal: toMoney(totalsSum.subtotal),
        discountAmount: toMoney(totalsSum.discountAmount),
        totalDue: toMoney(totalsSum.totalDue),
        vatableSales: toMoney(totalsSum.vatableSales),
        vatAmount: toMoney(totalsSum.vatAmount),
        taxExemptSales: toMoney(totalsSum.taxExemptSales),
      },
      byPaymentMethod,
    };
  },
};

export const getPricingRulesTool: ReadOnlyAiTool = {
  name: "get_pricing_rules",
  description:
    "Admin-only read-only lookup of current global pricing markup percentages (retail, wholesale, aftermarket) and hourly labor rate.",
  accessMode: "read-only",
  allowedRoles: ["admin"],
  declaration: {
    name: "get_pricing_rules",
    description:
      "Get the current global pricing markup rules (retailMarkup, wholesaleMarkup, aftermarketMarkup) and hourlyLaborRate.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  execute: async (_args, context) => {
    const prisma = requirePrisma(context);
    const rules = (await prisma.pricingRules?.findFirst?.({
      orderBy: { id: "asc" },
      select: {
        retailMarkup: true,
        wholesaleMarkup: true,
        aftermarketMarkup: true,
        hourlyLaborRate: true,
        updatedAt: true,
      },
    })) as Record<string, unknown> | null | undefined;

    if (!rules) {
      return { found: false, rules: null };
    }

    return {
      found: true,
      timezone: MANILA_TIMEZONE,
      rules: {
        retailMarkup: toMoney(rules.retailMarkup),
        wholesaleMarkup: toMoney(rules.wholesaleMarkup),
        aftermarketMarkup: toMoney(rules.aftermarketMarkup),
        hourlyLaborRate: toMoney(rules.hourlyLaborRate),
        updatedAt: formatManilaTimestamp(rules.updatedAt as TimestampInput),
      },
    };
  },
};

export const getPricingAndRateAuditLogsTool: ReadOnlyAiTool = {
  name: "get_pricing_and_rate_audit_logs",
  description:
    "Admin-only read-only lookup of recent pricing rule audit logs and workshop service rate change audit logs.",
  accessMode: "read-only",
  allowedRoles: ["admin"],
  declaration: {
    name: "get_pricing_and_rate_audit_logs",
    description:
      "Retrieve recent audit log entries for pricing markup rule changes and/or labor service rate changes.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        logType: {
          type: Type.STRING,
          description:
            "Which audit logs to fetch: 'service_rates', 'pricing_rules', or 'all'. Defaults to 'all'.",
        },
        limit: {
          type: Type.INTEGER,
          description: "Maximum number of recent log entries per category (1-20, default 5).",
        },
      },
    },
  },
  execute: async (args, context) => {
    const prisma = requirePrisma(context);
    const rawType = cleanString(args.logType)?.toLowerCase() ?? "all";
    const logType =
      rawType === "pricing_rules" || rawType === "service_rates"
        ? rawType
        : "all";
    const limit = clampLimit(args.limit, 5, 20);

    let pricingRulesLogs: Array<Record<string, unknown>> = [];
    let serviceRateLogs: Array<Record<string, unknown>> = [];

    if (logType === "all" || logType === "pricing_rules") {
      const rows = (await prisma.pricingRulesAuditLog?.findMany?.({
        orderBy: { createdAt: "desc" },
        take: limit,
        select: {
          userName: true,
          oldRetailMarkup: true,
          newRetailMarkup: true,
          oldWholesaleMarkup: true,
          newWholesaleMarkup: true,
          oldAftermarketMarkup: true,
          newAftermarketMarkup: true,
          oldHourlyLaborRate: true,
          newHourlyLaborRate: true,
          reason: true,
          createdAt: true,
        },
      })) as Array<Record<string, unknown>> | undefined;

      pricingRulesLogs = (rows ?? []).map((row) => ({
        userName: String(row.userName ?? ""),
        oldRetailMarkup: toMoney(row.oldRetailMarkup),
        newRetailMarkup: toMoney(row.newRetailMarkup),
        oldWholesaleMarkup: toMoney(row.oldWholesaleMarkup),
        newWholesaleMarkup: toMoney(row.newWholesaleMarkup),
        oldAftermarketMarkup: toMoney(row.oldAftermarketMarkup),
        newAftermarketMarkup: toMoney(row.newAftermarketMarkup),
        oldHourlyLaborRate: toMoney(row.oldHourlyLaborRate),
        newHourlyLaborRate: toMoney(row.newHourlyLaborRate),
        reason: String(row.reason ?? ""),
        createdAt: formatManilaTimestamp(row.createdAt as TimestampInput),
      }));
    }

    if (logType === "all" || logType === "service_rates") {
      const rows = (await prisma.serviceRateAuditLog?.findMany?.({
        orderBy: { createdAt: "desc" },
        take: limit,
        select: {
          serviceCode: true,
          oldRate: true,
          newRate: true,
          reason: true,
          userName: true,
          createdAt: true,
          service: {
            select: {
              name: true,
            },
          },
        },
      })) as Array<Record<string, unknown>> | undefined;

      serviceRateLogs = (rows ?? []).map((row) => {
        const svc = row.service as { name?: string } | null | undefined;
        return {
          serviceCode: String(row.serviceCode ?? ""),
          serviceName: svc?.name ? String(svc.name) : null,
          oldRate: toMoney(row.oldRate),
          newRate: toMoney(row.newRate),
          reason: String(row.reason ?? ""),
          userName: String(row.userName ?? ""),
          createdAt: formatManilaTimestamp(
            row.createdAt as Date | string | null | undefined
          ),
        };
      });
    }

    return {
      timezone: MANILA_TIMEZONE,
      logType,
      limit,
      pricingRulesLogs,
      serviceRateLogs,
    };
  },
};

export const getStaffShiftsTool: ReadOnlyAiTool = {
  name: "get_staff_shifts",
  description:
    "Admin-only read-only lookup of staff attendance shifts (e.g., currently clocked-in staff where status='on_shift', or shifts within a Manila date range).",
  accessMode: "read-only",
  allowedRoles: ["admin"],
  declaration: {
    name: "get_staff_shifts",
    description:
      "Query staff attendance shifts across the shop. Use status='on_shift' to see who is currently clocked in, or pass a Manila date preset ('today', 'yesterday', 'last_7_days', 'this_month').",
    parameters: {
      type: Type.OBJECT,
      properties: {
        status: {
          type: Type.STRING,
          description:
            "Optional shift status filter: 'on_shift', 'on_break', 'clocked_out', or 'all'.",
        },
        preset: {
          type: Type.STRING,
          description:
            "Optional Manila date range preset ('today', 'yesterday', 'last_7_days', 'this_month', 'custom'). Omit when asking simply who is currently clocked in.",
        },
        startDate: {
          type: Type.STRING,
          description: "Optional start date (YYYY-MM-DD in Asia/Manila).",
        },
        endDate: {
          type: Type.STRING,
          description: "Optional end date (YYYY-MM-DD in Asia/Manila).",
        },
        staffName: {
          type: Type.STRING,
          description: "Optional staff name substring filter.",
        },
        limit: {
          type: Type.INTEGER,
          description: "Maximum rows to return (1-50, default 25).",
        },
      },
    },
  },
  execute: async (args, context) => {
    const prisma = requirePrisma(context);
    const statusRaw = cleanString(args.status)?.toLowerCase();
    const limit = clampLimit(args.limit, 25, 50);
    const where: Record<string, unknown> = {};

    if (
      statusRaw === "on_shift" ||
      statusRaw === "on_break" ||
      statusRaw === "clocked_out"
    ) {
      where.status = statusRaw;
    }

    const staffName = cleanString(args.staffName);
    if (staffName) {
      where.staffName = { contains: staffName, mode: "insensitive" };
    }

    const hasDateFilter =
      Boolean(cleanString(args.preset)) ||
      Boolean(cleanString(args.startDate)) ||
      Boolean(cleanString(args.endDate));

    let rangeMeta: { startDateManila: string; endDateManila: string } | null =
      null;
    if (hasDateFilter) {
      const range = resolveManilaDateRange({
        preset: args.preset,
        startDate: cleanString(args.startDate),
        endDate: cleanString(args.endDate),
      });
      where.clockIn = {
        gte: range.startUtc,
        lte: range.endUtc,
      };
      rangeMeta = {
        startDateManila: range.startDateManila,
        endDateManila: range.endDateManila,
      };
    }

    const rows = (await prisma.staffShift?.findMany?.({
      where,
      orderBy: { clockIn: "desc" },
      take: limit,
      select: {
        staffName: true,
        terminalId: true,
        clockIn: true,
        clockOut: true,
        durationSeconds: true,
        breakDurationSeconds: true,
        status: true,
      },
    })) as Array<Record<string, unknown>> | undefined;

    const shifts = (rows ?? []).map(serializeShiftRecord);

    return {
      timezone: MANILA_TIMEZONE,
      scope: "all",
      statusFilter: statusRaw ?? "all",
      range: rangeMeta,
      count: shifts.length,
      shifts,
    };
  },
};

export const getStaffDirectoryTool: ReadOnlyAiTool = {
  name: "get_staff_directory",
  description:
    "Admin-only read-only lookup of staff profiles (fullName, employeeId, role, status). Strictly excludes emails, PINs, and credentials.",
  accessMode: "read-only",
  allowedRoles: ["admin"],
  declaration: {
    name: "get_staff_directory",
    description:
      "List staff profiles with fullName, employeeId, role, and status (never exposes emails, PINs, or password hashes).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        role: {
          type: Type.STRING,
          description:
            "Optional role filter ('admin', 'cashier', 'mechanic', 'inventory_clerk', 'staff').",
        },
        status: {
          type: Type.STRING,
          description: "Optional status filter (e.g., 'Active', 'Inactive').",
        },
        limit: {
          type: Type.INTEGER,
          description: "Maximum profiles to return (1-50, default 30).",
        },
      },
    },
  },
  execute: async (args, context) => {
    const prisma = requirePrisma(context);
    const limit = clampLimit(args.limit, 30, 50);
    const where: Record<string, unknown> = {};

    const role = cleanString(args.role)?.toLowerCase();
    if (role) {
      where.role = role;
    }

    const status = cleanString(args.status);
    if (status) {
      where.status = { equals: status, mode: "insensitive" };
    }

    // Strict allowlist select: NEVER select email, permissions, or auth credentials
    const rows = (await prisma.profile?.findMany?.({
      where,
      orderBy: { fullName: "asc" },
      take: limit,
      select: {
        fullName: true,
        employeeId: true,
        role: true,
        status: true,
      },
    })) as Array<Record<string, unknown>> | undefined;

    const staff = (rows ?? []).map((row) => ({
      fullName: row.fullName ? String(row.fullName) : null,
      employeeId: row.employeeId ? String(row.employeeId) : null,
      role: String(row.role ?? ""),
      status: String(row.status ?? ""),
    }));

    return {
      count: staff.length,
      staff,
    };
  },
};

export const getReceiptDetailsTool: ReadOnlyAiTool = {
  name: "get_receipt_details",
  description:
    "Read-only receipt and transaction lookup. Cashiers are strictly scoped server-side to their own cashierId; Admins can inspect any receipt.",
  accessMode: "read-only",
  allowedRoles: ["admin", "cashier"],
  declaration: {
    name: "get_receipt_details",
    description:
      "Look up a specific POS receipt by receiptNumber (e.g., 'RCP-0012') or list recent transactions. For Cashiers, results are strictly restricted to their own processed transactions.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        receiptNumber: {
          type: Type.STRING,
          description: "Receipt number to look up (e.g., 'RCP-0012').",
        },
        preset: {
          type: Type.STRING,
          description:
            "Optional Manila date range preset ('today', 'yesterday', 'last_7_days', 'this_month', 'custom').",
        },
        startDate: {
          type: Type.STRING,
          description: "Optional start date (YYYY-MM-DD in Asia/Manila).",
        },
        endDate: {
          type: Type.STRING,
          description: "Optional end date (YYYY-MM-DD in Asia/Manila).",
        },
        cashierName: {
          type: Type.STRING,
          description: "Optional cashier name filter (Admin only; ignored for Cashiers).",
        },
        paymentMethod: {
          type: Type.STRING,
          description: "Optional payment method filter.",
        },
        limit: {
          type: Type.INTEGER,
          description: "Maximum receipts to return when listing (1-20, default 10).",
        },
      },
    },
  },
  execute: async (args, context) => {
    const prisma = requirePrisma(context);
    const isCashier = context.roleScope === "cashier";
    const where: Record<string, unknown> = {};

    if (isCashier) {
      // Server-side self-scoping invariant: never trust model-supplied cashierId/cashierName
      where.cashierId = requireAuthenticatedUserId(context);
    } else {
      const cashierName = cleanString(args.cashierName);
      if (cashierName) {
        where.cashierName = { contains: cashierName, mode: "insensitive" };
      }
    }

    const receiptNumber = cleanString(args.receiptNumber);
    if (receiptNumber) {
      where.receiptNumber = { equals: receiptNumber, mode: "insensitive" };
    }

    const paymentMethod = cleanString(args.paymentMethod);
    if (paymentMethod) {
      where.paymentMethod = { equals: paymentMethod, mode: "insensitive" };
    }

    const hasDateFilter =
      Boolean(cleanString(args.preset)) ||
      Boolean(cleanString(args.startDate)) ||
      Boolean(cleanString(args.endDate));

    if (hasDateFilter) {
      const range = resolveManilaDateRange({
        preset: args.preset,
        startDate: cleanString(args.startDate),
        endDate: cleanString(args.endDate),
      });
      where.createdAt = {
        gte: range.startUtc,
        lte: range.endUtc,
      };
    }

    const limit = receiptNumber ? 1 : clampLimit(args.limit, 10, 20);

    const rows = (await prisma.transaction?.findMany?.({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
      select: {
        receiptNumber: true,
        cashierName: true,
        pricingMode: true,
        subtotal: true,
        discountType: true,
        discountAmount: true,
        totalDue: true,
        paymentMethod: true,
        vatableSales: true,
        vatAmount: true,
        taxExemptSales: true,
        createdAt: true,
        items: {
          select: {
            itemType: true,
            itemSkuOrCode: true,
            itemName: true,
            unitPrice: true,
            quantity: true,
            subtotal: true,
            bay: true,
            shelfLocation: true,
          },
        },
      },
    })) as Array<Record<string, unknown>> | undefined;

    const receipts = (rows ?? []).map(serializeTransactionRecord);

    return {
      timezone: MANILA_TIMEZONE,
      scope: isCashier ? "self" : "all",
      found: receipts.length > 0,
      count: receipts.length,
      receipts,
    };
  },
};

export const getMyShiftsTool: ReadOnlyAiTool = {
  name: "get_my_shifts",
  description:
    "Read-only lookup of the authenticated user's own shift attendance records (strictly filtered server-side by profileId === session userId).",
  accessMode: "read-only",
  allowedRoles: ["cashier", "admin"],
  declaration: {
    name: "get_my_shifts",
    description:
      "Check the currently logged-in user's own shift clock-in/clock-out timestamps, terminal, break duration, and status.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        preset: {
          type: Type.STRING,
          description:
            "Manila date range preset ('today', 'yesterday', 'last_7_days', 'this_month', 'custom'). Defaults to 'today'.",
        },
        startDate: {
          type: Type.STRING,
          description: "Optional start date (YYYY-MM-DD in Asia/Manila).",
        },
        endDate: {
          type: Type.STRING,
          description: "Optional end date (YYYY-MM-DD in Asia/Manila).",
        },
        limit: {
          type: Type.INTEGER,
          description: "Maximum shift records to return (1-20, default 10).",
        },
      },
    },
  },
  execute: async (args, context) => {
    const prisma = requirePrisma(context);
    const userId = requireAuthenticatedUserId(context);
    const range = resolveManilaDateRange({
      preset: args.preset ?? "today",
      startDate: cleanString(args.startDate),
      endDate: cleanString(args.endDate),
    });
    const limit = clampLimit(args.limit, 10, 20);

    const rows = (await prisma.staffShift?.findMany?.({
      where: {
        profileId: userId,
        clockIn: {
          gte: range.startUtc,
          lte: range.endUtc,
        },
      },
      orderBy: { clockIn: "desc" },
      take: limit,
      select: {
        staffName: true,
        terminalId: true,
        clockIn: true,
        clockOut: true,
        durationSeconds: true,
        breakDurationSeconds: true,
        status: true,
      },
    })) as Array<Record<string, unknown>> | undefined;

    const shifts = (rows ?? []).map(serializeShiftRecord);

    return {
      timezone: MANILA_TIMEZONE,
      scope: "self",
      range: {
        preset: range.preset,
        startDateManila: range.startDateManila,
        endDateManila: range.endDateManila,
      },
      count: shifts.length,
      shifts,
    };
  },
};

const ALL_SALES_PRICING_SHIFT_TOOLS: readonly ReadOnlyAiTool[] = [
  getSalesSummaryTool,
  getPricingRulesTool,
  getPricingAndRateAuditLogsTool,
  getStaffShiftsTool,
  getStaffDirectoryTool,
  getReceiptDetailsTool,
  getMyShiftsTool,
];

/**
 * Idempotently registers all SIAA-132 read-only tools in the centralized
 * AI tool registry (`lib/ai/tools.ts`).
 */
export function registerSalesPricingShiftTools(): void {
  for (const tool of ALL_SALES_PRICING_SHIFT_TOOLS) {
    registerReadOnlyTool(tool);
  }
}
