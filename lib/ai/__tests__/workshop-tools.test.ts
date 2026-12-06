import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { evaluateAiChatAccess } from "../auth-guard.ts";
import { handleAiChatPost } from "../chat-service.ts";
import { buildSwiftSystemInstruction } from "../gemini-client.ts";
import {
  executeReadOnlyTool,
  getGeminiToolDeclarations,
  getRegisteredReadOnlyTools,
  resetReadOnlyToolRegistryForTests,
} from "../tools.ts";
import {
  buildWorkOrderStatusVariants,
  ensureWorkshopReadOnlyToolsRegistered,
  registerWorkshopReadOnlyTools,
  type GetServiceBayAvailabilityResult,
  type LookupLaborServicesResult,
  type LookupWorkOrdersResult,
} from "../workshop-tools.ts";

function buildPostRequest(body: unknown): Request {
  return new Request("http://localhost:3000/api/ai/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  resetReadOnlyToolRegistryForTests();
  registerWorkshopReadOnlyTools();
});

describe("SIAA-131: Workshop Read-Only Tool Registration & Declarations", () => {
  it("registers all 3 workshop tools as read-only for both admin and cashier", () => {
    const registered = getRegisteredReadOnlyTools();
    const names = registered.map((t) => t.name).sort();

    assert.deepEqual(names, [
      "get_service_bay_availability",
      "lookup_labor_services",
      "lookup_work_orders",
    ]);

    for (const tool of registered) {
      assert.equal(tool.accessMode, "read-only");
      assert.deepEqual(tool.allowedRoles, ["admin", "cashier"]);
    }

    assert.equal(getGeminiToolDeclarations("admin").length, 3);
    assert.equal(getGeminiToolDeclarations("cashier").length, 3);
  });

  it("idempotently re-registers workshop tools after registry reset", () => {
    resetReadOnlyToolRegistryForTests();
    assert.equal(getRegisteredReadOnlyTools().length, 0);

    ensureWorkshopReadOnlyToolsRegistered();
    assert.equal(getRegisteredReadOnlyTools().length, 3);

    ensureWorkshopReadOnlyToolsRegistered();
    assert.equal(getRegisteredReadOnlyTools().length, 3);
  });
});

describe("SIAA-131 Scenario 1: Active Labor Service Rate & Duration Lookup", () => {
  it("filters active === true by default and returns exact active tune-up service", async () => {
    let capturedQueryArgs: Record<string, unknown> | undefined;

    const mockPrisma = {
      laborService: {
        findMany: async (queryArgs: Record<string, unknown>) => {
          capturedQueryArgs = queryArgs;
          const where = queryArgs.where as Record<string, unknown> | undefined;
          const allRows = [
            {
              code: "SVC-TUNE",
              name: "Full Tune-Up",
              bay: "Bay 1",
              rate: { toNumber: () => 450.0 },
              duration: "45 mins",
              description: "Complete engine tune-up and inspection",
              active: true,
            },
            {
              code: "SVC-TUNE-OLD",
              name: "Archived Legacy Tune-Up",
              bay: "Bay 1",
              rate: { toNumber: () => 300.0 },
              duration: "40 mins",
              description: "Deprecated tune-up package",
              active: false,
            },
          ];

          if (where?.active === true) {
            return allRows.filter((row) => row.active);
          }
          return allRows;
        },
      },
    };

    const result = (await executeReadOnlyTool({
      name: "lookup_labor_services",
      args: { query: "tune-up" },
      roleScope: "cashier",
      userId: "cashier-1",
      prismaOverride: mockPrisma,
    })) as LookupLaborServicesResult;

    assert.ok(capturedQueryArgs, "Expected Prisma laborService.findMany to be called");
    const where = capturedQueryArgs.where as Record<string, unknown>;
    assert.equal(where.active, true, "Default Prisma query must enforce active: true");

    assert.equal(result.found, true);
    assert.equal(result.count, 1);
    assert.equal(result.includeInactiveApplied, false);
    assert.deepEqual(result.services, [
      {
        code: "SVC-TUNE",
        name: "Full Tune-Up",
        bay: "Bay 1",
        rate: 450,
        duration: "45 mins",
        description: "Complete engine tune-up and inspection",
        active: true,
      },
    ]);
  });

  it("enforces active: true for cashier even when includeInactive is passed, but allows admin to view inactive services", async () => {
    const capturedWheres: Array<Record<string, unknown>> = [];
    const mockRows = [
      {
        code: "SVC-TUNE",
        name: "Full Tune-Up",
        bay: "Bay 1",
        rate: 450,
        duration: "45 mins",
        description: null,
        active: true,
      },
      {
        code: "SVC-OLD",
        name: "Archived Service",
        bay: "Bay 4",
        rate: 200,
        duration: "20 mins",
        description: null,
        active: false,
      },
    ];

    const mockPrisma = {
      laborService: {
        findMany: async (queryArgs: Record<string, unknown>) => {
          const where = (queryArgs.where ?? {}) as Record<string, unknown>;
          capturedWheres.push(where);
          return where.active === true
            ? mockRows.filter((r) => r.active)
            : mockRows;
        },
      },
    };

    const cashierResult = (await executeReadOnlyTool({
      name: "lookup_labor_services",
      args: { includeInactive: true },
      roleScope: "cashier",
      userId: "cashier-1",
      prismaOverride: mockPrisma,
    })) as LookupLaborServicesResult;

    assert.equal(capturedWheres[0].active, true);
    assert.equal(cashierResult.includeInactiveApplied, false);
    assert.equal(cashierResult.count, 1);
    assert.equal(cashierResult.services[0].code, "SVC-TUNE");

    const adminResult = (await executeReadOnlyTool({
      name: "lookup_labor_services",
      args: { includeInactive: true },
      roleScope: "admin",
      userId: "admin-1",
      prismaOverride: mockPrisma,
    })) as LookupLaborServicesResult;

    assert.equal("active" in capturedWheres[1], false);
    assert.equal(adminResult.includeInactiveApplied, true);
    assert.equal(adminResult.count, 2);
  });
});

describe("SIAA-131 Scenario 2: Real-Time Service Bay Availability", () => {
  it("lists the 2 AVAILABLE bays with exact names/types and notes 1 OCCUPIED bay", async () => {
    let capturedSelect: Record<string, unknown> | undefined;

    const mockPrisma = {
      serviceBay: {
        findMany: async (queryArgs: Record<string, unknown>) => {
          capturedSelect = queryArgs.select as Record<string, unknown>;
          return [
            {
              name: "Bay 1 (Quick Bay)",
              bayType: "Express",
              status: "AVAILABLE",
              displayOrder: 1,
              workOrders: [],
            },
            {
              name: "Bay 2 (Scooter Bay)",
              bayType: "Specialist",
              status: "OCCUPIED",
              displayOrder: 2,
              workOrders: [
                {
                  orderNumber: "WO-2026-004",
                  plateNumber: "ABC-1234",
                  customerName: "Pedro Cruz",
                  vehicleModel: "Yamaha NMAX 155",
                  serviceCode: "SVC-TUNE",
                  serviceName: "Full Tune-Up",
                  status: "IN_PROGRESS",
                  estimatedDurationMinutes: 45,
                  startedAt: new Date("2026-12-07T01:00:00.000Z"),
                  mechanic: {
                    fullName: "Juan Dela Cruz",
                    email: "secret@swift.local",
                    pinHash: "$2b$10$secret",
                  },
                },
              ],
            },
            {
              name: "Bay 3 (Mechanical Bay)",
              bayType: "Diagnostic",
              status: "AVAILABLE",
              displayOrder: 3,
              workOrders: [],
            },
          ];
        },
      },
    };

    const result = (await executeReadOnlyTool({
      name: "get_service_bay_availability",
      args: { status: "AVAILABLE" },
      roleScope: "cashier",
      userId: "cashier-1",
      prismaOverride: mockPrisma,
    })) as GetServiceBayAvailabilityResult;

    // Verify Prisma nested mechanic select only requests fullName
    const woSelect = (
      capturedSelect?.workOrders as { select?: Record<string, unknown> }
    )?.select;
    assert.deepEqual(woSelect?.mechanic, { select: { fullName: true } });

    assert.equal(result.found, true);
    assert.equal(result.count, 2);
    assert.deepEqual(
      result.bays.map((b) => ({ name: b.name, bayType: b.bayType, status: b.status })),
      [
        { name: "Bay 1 (Quick Bay)", bayType: "Express", status: "AVAILABLE" },
        { name: "Bay 3 (Mechanical Bay)", bayType: "Diagnostic", status: "AVAILABLE" },
      ]
    );
    assert.equal(result.summary.totalBays, 3);
    assert.equal(result.summary.availableCount, 2);
    assert.equal(result.summary.occupiedCount, 1);
    assert.equal(result.summary.queuedCount, 0);
  });

  it("verifies bay status counts and active work order links against seeded SWIFT workshop data", async () => {
    // Mirrors supabase/seed.sql sections 10 & 11
    const seededBays = [
      {
        name: "Bay 1 (Quick Bay)",
        bayType: "Express",
        status: "OCCUPIED",
        displayOrder: 1,
        workOrders: [
          {
            orderNumber: "WO-2026-0001",
            plateNumber: "ND-10492",
            customerName: "Juan dela Cruz",
            vehicleModel: "Yamaha NMAX 155",
            serviceCode: "SRV-OIL-01",
            serviceName: "Oil Change + Brake Pads",
            status: "IN PROGRESS",
            estimatedDurationMinutes: 30,
            startedAt: new Date("2026-12-07T01:10:00.000Z"),
            mechanic: { fullName: "Dante Reyes" },
          },
        ],
      },
      {
        name: "Bay 2 (Scooter Bay)",
        bayType: "Specialist",
        status: "OCCUPIED",
        displayOrder: 2,
        workOrders: [
          {
            orderNumber: "WO-2026-0002",
            plateNumber: "NC-88412",
            customerName: "Ramon Bautista",
            vehicleModel: "Honda Click 150i",
            serviceCode: "SRV-CVT-01",
            serviceName: "Full CVT Overhaul",
            status: "IN PROGRESS",
            estimatedDurationMinutes: 45,
            startedAt: new Date("2026-12-07T01:10:00.000Z"),
            mechanic: { fullName: "Dante Reyes" },
          },
        ],
      },
      {
        name: "Bay 3 (Mechanical Bay)",
        bayType: "Diagnostic",
        status: "QUEUED",
        displayOrder: 3,
        workOrders: [
          {
            orderNumber: "WO-2026-0003",
            plateNumber: "NE-33901",
            customerName: "Eduardo Santos",
            vehicleModel: "Suzuki Raider 150 Fi",
            serviceCode: "SRV-BRK-01",
            serviceName: "Clutch Replacement",
            status: "QUEUED",
            estimatedDurationMinutes: 60,
            startedAt: null,
            mechanic: null,
          },
        ],
      },
      {
        name: "Bay 4 (Heavy Repair)",
        bayType: "Overhaul",
        status: "AVAILABLE",
        displayOrder: 4,
        workOrders: [],
      },
    ];

    const result = (await executeReadOnlyTool({
      name: "get_service_bay_availability",
      args: {},
      roleScope: "admin",
      userId: "admin-1",
      prismaOverride: {
        serviceBay: { findMany: async () => seededBays },
      },
    })) as GetServiceBayAvailabilityResult;

    assert.equal(result.found, true);
    assert.equal(result.summary.totalBays, 4);
    assert.equal(result.summary.availableCount, 1);
    assert.equal(result.summary.occupiedCount, 2);
    assert.equal(result.summary.queuedCount, 1);
    assert.equal(result.bays[0].activeWorkOrderCount, 1);
    assert.equal(result.bays[0].activeWorkOrders[0].mechanicName, "Dante Reyes");
    assert.equal(result.bays[2].activeWorkOrders[0].mechanicName, null);
    assert.equal(result.bays[3].activeWorkOrderCount, 0);
  });
});

describe("SIAA-131 Scenario 3: Work Order Lookup & Safe Mechanic Field Projection", () => {
  it("looks up WO-2026-004 and plate ABC-1234 and projects ONLY mechanic.fullName", async () => {
    let capturedArgs: Record<string, unknown> | undefined;

    const mockWorkOrderRow = {
      orderNumber: "WO-2026-004",
      plateNumber: "ABC-1234",
      customerName: "Maria Santos",
      vehicleModel: "Honda Click 150i",
      serviceCode: "SVC-TUNE",
      serviceName: "Full Tune-Up",
      status: "IN_PROGRESS",
      estimatedDurationMinutes: 45,
      startedAt: new Date("2026-12-07T01:00:00.000Z"),
      completedAt: null,
      bay: {
        name: "Bay 2",
        bayType: "Specialist",
      },
      // Simulate extra sensitive fields to guarantee DTO mapper strips them
      mechanic: {
        fullName: "Juan Dela Cruz",
        email: "juan.mechanic@swift.local",
        employeeId: "EMP-009",
        pinHash: "$2b$10$DO_NOT_LEAK",
        role: "mechanic",
        permissions: { can_adjust_stock: false },
      },
    };

    const mockPrisma = {
      workOrder: {
        findMany: async (queryArgs: Record<string, unknown>) => {
          capturedArgs = queryArgs;
          return [mockWorkOrderRow];
        },
      },
    };

    const byOrder = (await executeReadOnlyTool({
      name: "lookup_work_orders",
      args: { orderNumber: "WO-2026-004" },
      roleScope: "cashier",
      userId: "cashier-1",
      prismaOverride: mockPrisma,
    })) as LookupWorkOrdersResult;

    const select = capturedArgs?.select as Record<string, unknown>;
    assert.deepEqual(
      select?.mechanic,
      { select: { fullName: true } },
      "Prisma workOrder query must project ONLY mechanic.fullName"
    );

    assert.equal(byOrder.found, true);
    assert.equal(byOrder.count, 1);
    assert.deepEqual(byOrder.workOrders[0], {
      orderNumber: "WO-2026-004",
      plateNumber: "ABC-1234",
      customerName: "Maria Santos",
      vehicleModel: "Honda Click 150i",
      serviceCode: "SVC-TUNE",
      serviceName: "Full Tune-Up",
      status: "IN_PROGRESS",
      estimatedDurationMinutes: 45,
      startedAt: "2026-12-07T01:00:00.000Z",
      completedAt: null,
      bayName: "Bay 2",
      bayType: "Specialist",
      mechanicName: "Juan Dela Cruz",
    });

    const serialized = JSON.stringify(byOrder);
    assert.equal(serialized.includes("juan.mechanic@swift.local"), false);
    assert.equal(serialized.includes("DO_NOT_LEAK"), false);
    assert.equal(serialized.includes("EMP-009"), false);
    assert.equal(serialized.includes("pinHash"), false);

    // Also verify lookup by plateNumber
    const byPlate = (await executeReadOnlyTool({
      name: "lookup_work_orders",
      args: { plateNumber: "ABC-1234" },
      roleScope: "cashier",
      userId: "cashier-1",
      prismaOverride: mockPrisma,
    })) as LookupWorkOrdersResult;

    assert.equal(byPlate.found, true);
    assert.equal(byPlate.workOrders[0].orderNumber, "WO-2026-004");
    assert.equal(byPlate.workOrders[0].mechanicName, "Juan Dela Cruz");
  });

  it("normalizes IN_PROGRESS and IN PROGRESS status variants in Prisma filters", () => {
    const fromUnderscore = buildWorkOrderStatusVariants("IN_PROGRESS");
    assert.ok(fromUnderscore.includes("IN_PROGRESS"));
    assert.ok(fromUnderscore.includes("IN PROGRESS"));

    const fromSpace = buildWorkOrderStatusVariants("IN PROGRESS");
    assert.ok(fromSpace.includes("IN_PROGRESS"));
    assert.ok(fromSpace.includes("IN PROGRESS"));
  });
});

describe("SIAA-131 Scenario 4: Unknown Work Order / Unknown Service Handling", () => {
  it("clearly reports when work order WO-9999 is not found in SWIFT", async () => {
    const result = (await executeReadOnlyTool({
      name: "lookup_work_orders",
      args: { orderNumber: "WO-9999" },
      roleScope: "cashier",
      userId: "cashier-1",
      prismaOverride: {
        workOrder: {
          findMany: async () => [],
        },
      },
    })) as LookupWorkOrdersResult;

    assert.equal(result.found, false);
    assert.equal(result.count, 0);
    assert.deepEqual(result.workOrders, []);
    assert.match(result.message, /WO-9999/);
    assert.match(result.message, /not found in SWIFT/i);
  });

  it("clearly reports when an unknown labor service is requested", async () => {
    const result = (await executeReadOnlyTool({
      name: "lookup_labor_services",
      args: { query: "Jet Engine Overhaul" },
      roleScope: "cashier",
      userId: "cashier-1",
      prismaOverride: {
        laborService: {
          findMany: async () => [],
        },
      },
    })) as LookupLaborServicesResult;

    assert.equal(result.found, false);
    assert.equal(result.count, 0);
    assert.match(result.message, /Jet Engine Overhaul/);
    assert.match(result.message, /found in SWIFT/i);
  });
});

describe("SIAA-131 End-to-End Guardrail Pass-Through & System Instruction", () => {
  const counterPrompts = [
    "How much is a tune-up and how long does it take?",
    "Which service bays are free right now?",
    "What is the status of WO-2026-004?",
    "Check plate ABC-1234",
    "What is the status of WO-9999?",
  ];

  for (const prompt of counterPrompts) {
    it(`allows counter Q&A prompt through POST /api/ai/chat without false-positive refusal: "${prompt}"`, async () => {
      let calledGemini = 0;

      const response = await handleAiChatPost(
        buildPostRequest({
          messages: [{ role: "user", content: prompt }],
        }),
        {
          resolveAuth: async () =>
            evaluateAiChatAccess("cashier-1", {
              role: "cashier",
              status: "Active",
            }),
          generateReply: async () => {
            calledGemini += 1;
            return "Grounded workshop answer.";
          },
        }
      );

      assert.equal(response.status, 200);
      assert.equal(calledGemini, 1);
    });
  }

  it("instructs Gemini to ground workshop answers with SIAA-131 read-only tools", () => {
    const prompt = buildSwiftSystemInstruction("cashier");
    assert.ok(prompt.includes("lookup_labor_services"));
    assert.ok(prompt.includes("get_service_bay_availability"));
    assert.ok(prompt.includes("lookup_work_orders"));
    assert.match(prompt, /not found in SWIFT/i);
  });
});
