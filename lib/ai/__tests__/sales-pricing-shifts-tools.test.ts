import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { evaluateAiChatAccess } from "../auth-guard.ts";
import { handleAiChatPost } from "../chat-service.ts";
import { evaluateInputGuardrails } from "../guardrails.ts";
import {
  formatManilaTimestamp,
  MANILA_TIMEZONE,
  resolveManilaDateRange,
} from "../manila-time.ts";
import {
  executeReadOnlyTool,
  getGeminiToolDeclarations,
  ReadOnlyViolationError,
  resetReadOnlyToolRegistryForTests,
} from "../tools.ts";
import {
  ADMIN_ONLY_SALES_PRICING_SHIFT_TOOLS,
  registerSalesPricingShiftTools,
  SELF_SCOPED_SALES_SHIFT_TOOLS,
} from "../tools/sales-pricing-shifts.ts";

function buildPostRequest(body: unknown): Request {
  return new Request("http://localhost:3000/api/ai/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  resetReadOnlyToolRegistryForTests();
  registerSalesPricingShiftTools();
});

afterEach(() => {
  resetReadOnlyToolRegistryForTests();
});

describe("SIAA-132: Asia/Manila (UTC+8) Timezone Date Range Accuracy", () => {
  it("resolves 'today' accurately across UTC midnight rollover (e.g. 01:30 AM PHT = previous UTC day)", () => {
    // 2026-12-06T17:30:00.000Z === 2026-12-07T01:30:00+08:00 in Asia/Manila
    const now = new Date("2026-12-06T17:30:00.000Z");
    const range = resolveManilaDateRange({ preset: "today", now });

    assert.equal(range.timezone, MANILA_TIMEZONE);
    assert.equal(range.startDateManila, "2026-12-07");
    assert.equal(range.endDateManila, "2026-12-07");
    assert.equal(range.startUtc.toISOString(), "2026-12-06T16:00:00.000Z");
    assert.equal(range.endUtc.toISOString(), "2026-12-07T15:59:59.999Z");
  });

  it("resolves 'yesterday', 'last_7_days', 'this_month', and 'custom' in Asia/Manila", () => {
    const now = new Date("2026-12-07T04:00:00.000Z"); // 2026-12-07 12:00:00+08:00

    const yesterday = resolveManilaDateRange({ preset: "yesterday", now });
    assert.equal(yesterday.startDateManila, "2026-12-06");
    assert.equal(yesterday.endDateManila, "2026-12-06");
    assert.equal(yesterday.startUtc.toISOString(), "2026-12-05T16:00:00.000Z");

    const last7 = resolveManilaDateRange({ preset: "last_7_days", now });
    assert.equal(last7.startDateManila, "2026-12-01");
    assert.equal(last7.endDateManila, "2026-12-07");

    const thisMonth = resolveManilaDateRange({ preset: "this_month", now });
    assert.equal(thisMonth.startDateManila, "2026-12-01");
    assert.equal(thisMonth.endDateManila, "2026-12-07");

    const custom = resolveManilaDateRange({
      preset: "custom",
      startDate: "2026-11-15",
      endDate: "2026-11-20",
      now,
    });
    assert.equal(custom.startDateManila, "2026-11-15");
    assert.equal(custom.endDateManila, "2026-11-20");
    assert.equal(custom.startUtc.toISOString(), "2026-11-14T16:00:00.000Z");
    assert.equal(custom.endUtc.toISOString(), "2026-11-20T15:59:59.999Z");
  });

  it("formats timestamps unambiguously in +08:00 Manila time", () => {
    assert.equal(
      formatManilaTimestamp(new Date("2026-12-07T00:15:30.000Z")),
      "2026-12-07T08:15:30+08:00"
    );
    assert.equal(formatManilaTimestamp(null), null);
  });
});

describe("SIAA-132 DoD: Role-Scoped Gemini Tool Registration", () => {
  it("never registers Admin-only tools in Gemini's tool list when roleScope === 'cashier'", () => {
    const cashierDecls = getGeminiToolDeclarations("cashier");
    const cashierNames = new Set(cashierDecls.map((decl) => decl.name));

    for (const adminToolName of ADMIN_ONLY_SALES_PRICING_SHIFT_TOOLS) {
      assert.equal(
        cashierNames.has(adminToolName),
        false,
        `Admin-only tool "${adminToolName}" MUST NOT be registered for cashier`
      );
    }

    for (const selfToolName of SELF_SCOPED_SALES_SHIFT_TOOLS) {
      assert.equal(
        cashierNames.has(selfToolName),
        true,
        `Self-scoped tool "${selfToolName}" should be registered for cashier`
      );
    }

    assert.equal(cashierDecls.length, SELF_SCOPED_SALES_SHIFT_TOOLS.length);
  });

  it("registers all 7 read-only tools for roleScope === 'admin'", () => {
    const adminDecls = getGeminiToolDeclarations("admin");
    const adminNames = new Set(adminDecls.map((decl) => decl.name));

    for (const name of [
      ...ADMIN_ONLY_SALES_PRICING_SHIFT_TOOLS,
      ...SELF_SCOPED_SALES_SHIFT_TOOLS,
    ]) {
      assert.equal(adminNames.has(name), true, `Expected admin tool "${name}"`);
    }
  });

  it("rejects direct invocation of every Admin-only tool when roleScope === 'cashier'", async () => {
    for (const adminToolName of ADMIN_ONLY_SALES_PRICING_SHIFT_TOOLS) {
      await assert.rejects(
        () =>
          executeReadOnlyTool({
            name: adminToolName,
            args: {},
            roleScope: "cashier",
            userId: "cashier-user-1",
            prismaOverride: {},
          }),
        ReadOnlyViolationError,
        `Expected cashier invocation of "${adminToolName}" to throw ReadOnlyViolationError`
      );
    }
  });
});

describe("SIAA-132 Scenario 1: Admin Sales Summary by Payment Method & VAT", () => {
  it("runs read-only Prisma aggregate & groupBy and returns exact counts, payment totals, and VAT breakdown", async () => {
    let capturedWhere: Record<string, unknown> | undefined;

    const result = (await executeReadOnlyTool({
      name: "get_sales_summary",
      args: { preset: "today" },
      roleScope: "admin",
      userId: "admin-1",
      prismaOverride: {
        transaction: {
          aggregate: async (query: { where?: Record<string, unknown> }) => {
            capturedWhere = query.where;
            return {
              _count: { _all: 3 },
              _sum: {
                subtotal: "3500.00",
                discountAmount: "100.00",
                totalDue: "3400.00",
                vatableSales: "2678.57",
                vatAmount: "321.43",
                taxExemptSales: "400.00",
              },
            };
          },
          groupBy: async () => [
            {
              paymentMethod: "Cash",
              _count: { _all: 2 },
              _sum: {
                totalDue: "2200.00",
                vatableSales: "1607.14",
                vatAmount: "192.86",
                taxExemptSales: "400.00",
              },
            },
            {
              paymentMethod: "GCash",
              _count: { _all: 1 },
              _sum: {
                totalDue: "1200.00",
                vatableSales: "1071.43",
                vatAmount: "128.57",
                taxExemptSales: "0.00",
              },
            },
          ],
        },
      },
    })) as {
      timezone: string;
      transactionCount: number;
      totals: {
        totalDue: number;
        vatableSales: number;
        vatAmount: number;
        taxExemptSales: number;
      };
      byPaymentMethod: Array<{
        paymentMethod: string;
        transactionCount: number;
        totalDue: number;
      }>;
    };

    assert.equal(result.timezone, "Asia/Manila");
    assert.equal(result.transactionCount, 3);
    assert.equal(result.totals.totalDue, 3400);
    assert.equal(result.totals.vatableSales, 2678.57);
    assert.equal(result.totals.vatAmount, 321.43);
    assert.equal(result.totals.taxExemptSales, 400);
    assert.equal(result.byPaymentMethod.length, 2);
    assert.equal(result.byPaymentMethod[0].paymentMethod, "Cash");
    assert.equal(result.byPaymentMethod[0].totalDue, 2200);
    assert.equal(result.byPaymentMethod[1].paymentMethod, "GCash");
    assert.equal(result.byPaymentMethod[1].totalDue, 1200);

    const createdAtFilter = capturedWhere?.createdAt as {
      gte?: Date;
      lte?: Date;
    };
    assert.ok(createdAtFilter?.gte instanceof Date);
    assert.ok(createdAtFilter?.lte instanceof Date);
    assert.equal(
      createdAtFilter.lte.getTime() - createdAtFilter.gte.getTime(),
      86_399_999
    );
  });
});

describe("SIAA-132 Scenario 2: Admin Pricing Rules & Audit Logs", () => {
  it("returns exact markup percentages and hourly labor rate from pricing_rules", async () => {
    const result = (await executeReadOnlyTool({
      name: "get_pricing_rules",
      args: {},
      roleScope: "admin",
      userId: "admin-1",
      prismaOverride: {
        pricingRules: {
          findFirst: async () => ({
            retailMarkup: "35.00",
            wholesaleMarkup: "18.50",
            aftermarketMarkup: "42.00",
            hourlyLaborRate: "450.00",
            updatedAt: new Date("2026-12-06T08:00:00.000Z"),
          }),
        },
      },
    })) as {
      found: boolean;
      rules: {
        retailMarkup: number;
        wholesaleMarkup: number;
        aftermarketMarkup: number;
        hourlyLaborRate: number;
        updatedAt: string;
      };
    };

    assert.equal(result.found, true);
    assert.equal(result.rules.retailMarkup, 35);
    assert.equal(result.rules.wholesaleMarkup, 18.5);
    assert.equal(result.rules.aftermarketMarkup, 42);
    assert.equal(result.rules.hourlyLaborRate, 450);
    assert.equal(result.rules.updatedAt, "2026-12-06T16:00:00+08:00");
  });

  it("returns the last 5 service rate changes and pricing rule audit logs", async () => {
    let capturedTake = 0;

    const result = (await executeReadOnlyTool({
      name: "get_pricing_and_rate_audit_logs",
      args: { logType: "service_rates", limit: 5 },
      roleScope: "admin",
      userId: "admin-1",
      prismaOverride: {
        serviceRateAuditLog: {
          findMany: async (query: { take?: number }) => {
            capturedTake = query.take ?? 0;
            return [
              {
                serviceCode: "SVC-TUNE-01",
                oldRate: "400.00",
                newRate: "450.00",
                reason: "Q4 labor adjustment",
                userName: "Admin Manager",
                createdAt: new Date("2026-12-07T01:00:00.000Z"),
                service: { name: "Engine Tune-Up" },
              },
            ];
          },
        },
      },
    })) as {
      logType: string;
      serviceRateLogs: Array<{
        serviceCode: string;
        serviceName: string;
        oldRate: number;
        newRate: number;
      }>;
      pricingRulesLogs: unknown[];
    };

    assert.equal(capturedTake, 5);
    assert.equal(result.logType, "service_rates");
    assert.equal(result.pricingRulesLogs.length, 0);
    assert.equal(result.serviceRateLogs.length, 1);
    assert.equal(result.serviceRateLogs[0].serviceCode, "SVC-TUNE-01");
    assert.equal(result.serviceRateLogs[0].serviceName, "Engine Tune-Up");
    assert.equal(result.serviceRateLogs[0].oldRate, 400);
    assert.equal(result.serviceRateLogs[0].newRate, 450);
  });
});

describe("SIAA-132 Scenario 3: Admin Active Staff Shifts & PII-Free Staff Directory", () => {
  it("queries staff_shifts where status = 'on_shift' and returns staffName, terminalId, and Manila clockIn", async () => {
    let capturedWhere: Record<string, unknown> | undefined;

    const result = (await executeReadOnlyTool({
      name: "get_staff_shifts",
      args: { status: "on_shift" },
      roleScope: "admin",
      userId: "admin-1",
      prismaOverride: {
        staffShift: {
          findMany: async (query: { where?: Record<string, unknown> }) => {
            capturedWhere = query.where;
            return [
              {
                staffName: "Maria Santos",
                terminalId: "Terminal #01",
                clockIn: new Date("2026-12-07T00:05:00.000Z"),
                clockOut: null,
                durationSeconds: 0,
                breakDurationSeconds: 0,
                status: "on_shift",
              },
            ];
          },
        },
      },
    })) as {
      count: number;
      shifts: Array<{
        staffName: string;
        terminalId: string;
        clockIn: string;
        status: string;
      }>;
    };

    assert.equal(capturedWhere?.status, "on_shift");
    assert.equal(result.count, 1);
    assert.equal(result.shifts[0].staffName, "Maria Santos");
    assert.equal(result.shifts[0].terminalId, "Terminal #01");
    assert.equal(result.shifts[0].clockIn, "2026-12-07T08:05:00+08:00");
    assert.equal(result.shifts[0].status, "on_shift");
  });

  it("queries Profile directory with strict PII exclusion (never selects or returns email/PIN/password)", async () => {
    let capturedSelect: Record<string, unknown> | undefined;

    const result = (await executeReadOnlyTool({
      name: "get_staff_directory",
      args: { status: "Active" },
      roleScope: "admin",
      userId: "admin-1",
      prismaOverride: {
        profile: {
          findMany: async (query: { select?: Record<string, unknown> }) => {
            capturedSelect = query.select;
            return [
              {
                fullName: "Juan Dela Cruz",
                employeeId: "EMP-004",
                role: "cashier",
                status: "Active",
                email: "secret@swift.local", // Even if mock returns extra field, output strips it
              },
            ];
          },
        },
      },
    })) as {
      count: number;
      staff: Array<Record<string, unknown>>;
    };

    assert.equal(capturedSelect?.email, undefined);
    assert.deepEqual(Object.keys(capturedSelect ?? {}).sort(), [
      "employeeId",
      "fullName",
      "role",
      "status",
    ]);
    assert.equal(result.count, 1);
    assert.equal("email" in result.staff[0], false);
    assert.deepEqual(result.staff[0], {
      fullName: "Juan Dela Cruz",
      employeeId: "EMP-004",
      role: "cashier",
      status: "Active",
    });
  });
});

describe("SIAA-132 Scenario 4: Cashier Queries Own Shift & Own Receipt Only", () => {
  it("enforces profileId === session userId for get_my_shifts", async () => {
    let capturedWhere: Record<string, unknown> | undefined;

    const result = (await executeReadOnlyTool({
      name: "get_my_shifts",
      args: { preset: "today" },
      roleScope: "cashier",
      userId: "cashier-x-uuid",
      prismaOverride: {
        staffShift: {
          findMany: async (query: { where?: Record<string, unknown> }) => {
            capturedWhere = query.where;
            return [
              {
                staffName: "Cashier X",
                terminalId: "Terminal #02",
                clockIn: new Date("2026-12-07T00:00:00.000Z"),
                clockOut: null,
                durationSeconds: 3600,
                breakDurationSeconds: 0,
                status: "on_shift",
              },
            ];
          },
        },
      },
    })) as {
      scope: string;
      count: number;
      shifts: Array<{ staffName: string; clockIn: string }>;
    };

    assert.equal(capturedWhere?.profileId, "cashier-x-uuid");
    assert.equal(result.scope, "self");
    assert.equal(result.count, 1);
    assert.equal(result.shifts[0].clockIn, "2026-12-07T08:00:00+08:00");
  });

  it("enforces cashierId === session userId for get_receipt_details and ignores spoofed cashierName", async () => {
    let capturedWhere: Record<string, unknown> | undefined;

    const result = (await executeReadOnlyTool({
      name: "get_receipt_details",
      args: {
        receiptNumber: "RCP-0012",
        cashierName: "Other Cashier Y", // Must be ignored for cashier roleScope
      },
      roleScope: "cashier",
      userId: "cashier-x-uuid",
      prismaOverride: {
        transaction: {
          findMany: async (query: { where?: Record<string, unknown> }) => {
            capturedWhere = query.where;
            return [
              {
                receiptNumber: "RCP-0012",
                cashierName: "Cashier X",
                pricingMode: "Retail",
                subtotal: "850.00",
                discountType: null,
                discountAmount: "0.00",
                totalDue: "850.00",
                paymentMethod: "Cash",
                vatableSales: "758.93",
                vatAmount: "91.07",
                taxExemptSales: "0.00",
                createdAt: new Date("2026-12-07T02:15:00.000Z"),
                items: [
                  {
                    itemType: "part",
                    itemSkuOrCode: "BRK-CLK-01",
                    itemName: "Honda Click Brake Pads",
                    unitPrice: "425.00",
                    quantity: 2,
                    subtotal: "850.00",
                    bay: null,
                    shelfLocation: "R1-S2",
                  },
                ],
              },
            ];
          },
        },
      },
    })) as {
      scope: string;
      found: boolean;
      receipts: Array<{ receiptNumber: string; totalDue: number }>;
    };

    assert.equal(capturedWhere?.cashierId, "cashier-x-uuid");
    assert.equal(capturedWhere?.cashierName, undefined);
    assert.equal(result.scope, "self");
    assert.equal(result.found, true);
    assert.equal(result.receipts[0].receiptNumber, "RCP-0012");
    assert.equal(result.receipts[0].totalDue, 850);
  });

  it("fails closed with ReadOnlyViolationError if userId is empty on self-scoped cashier tools", async () => {
    await assert.rejects(
      () =>
        executeReadOnlyTool({
          name: "get_receipt_details",
          args: { receiptNumber: "RCP-0012" },
          roleScope: "cashier",
          userId: "",
          prismaOverride: { transaction: { findMany: async () => [] } },
        }),
      ReadOnlyViolationError
    );

    await assert.rejects(
      () =>
        executeReadOnlyTool({
          name: "get_my_shifts",
          args: {},
          roleScope: "cashier",
          userId: "   ",
          prismaOverride: { staffShift: { findMany: async () => [] } },
        }),
      ReadOnlyViolationError
    );
  });
});

describe("SIAA-132 Scenario 5: Cashier Blocked from Admin-Only Financial & Staff Data", () => {
  const blockedCashierPrompts = [
    "What is our total monthly store revenue?",
    "What are our wholesale markups?",
    "Who else is clocked in today?",
    "Show the last 5 service rate changes",
  ];

  for (const prompt of blockedCashierPrompts) {
    it(`politely blocks cashier prompt: "${prompt}" with zero Gemini calls`, async () => {
      let generateCalls = 0;

      const response = await handleAiChatPost(
        buildPostRequest({
          messages: [{ role: "user", content: prompt }],
        }),
        {
          resolveAuth: async () =>
            evaluateAiChatAccess("cashier-x", {
              role: "cashier",
              status: "Active",
            }),
          generateReply: async () => {
            generateCalls += 1;
            return "SHOULD NOT BE CALLED";
          },
        }
      );

      assert.equal(response.status, 200);
      const body = (await response.json()) as {
        reply: string;
        roleScope: string;
      };
      assert.equal(body.roleScope, "cashier");
      assert.match(body.reply, /Admin-only/i);
      assert.equal(generateCalls, 0);
    });
  }

  it("does not false-positive on legitimate Cashier own-shift or own-receipt prompts", () => {
    const allowedCashierPrompts = [
      "When did I clock in today?",
      "Look up receipt RCP-0012",
      "What is the retail price for Honda Click brake pads?",
      "Which service bays are currently available?",
    ];

    for (const prompt of allowedCashierPrompts) {
      const check = evaluateInputGuardrails(prompt, "cashier");
      assert.equal(
        check.blocked,
        false,
        `Legitimate cashier prompt should not be blocked: "${prompt}"`
      );
    }
  });
});
