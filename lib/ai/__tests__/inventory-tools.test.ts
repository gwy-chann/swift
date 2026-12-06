import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { evaluateAiChatAccess } from "../auth-guard.ts";
import { handleAiChatPost } from "../chat-service.ts";
import { buildSwiftSystemInstruction } from "../gemini-client.ts";
import {
  buildProductSelectForRole,
  INVENTORY_TOOL_LIMITS,
  lookupStockAdjustmentLogsTool,
  registerInventoryReadOnlyTools,
  type LookupMotomatcherFitmentsResult,
  type LookupStockAdjustmentLogsResult,
  type SearchInventoryProductsResult,
} from "../inventory-tools.ts";
import {
  executeReadOnlyTool,
  getGeminiToolDeclarations,
  ReadOnlyViolationError,
  resetReadOnlyToolRegistryForTests,
} from "../tools.ts";

function buildPostRequest(body: unknown): Request {
  return new Request("http://localhost:3000/api/ai/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function makeDecimal(value: number) {
  return {
    toNumber: () => value,
    toString: () => value.toFixed(2),
  };
}

const SAMPLE_PRODUCTS = [
  {
    sku: "BRK-HON-01",
    name: "Honda Click Front Brake Pads",
    category: "Brakes",
    brand: "Honda",
    model: "Click 125i",
    oem: true,
    stock: 12,
    minThreshold: 5,
    retail: makeDecimal(350),
    wholesale: makeDecimal(290),
    cost: makeDecimal(180),
    location: "Aisle A",
    rackId: "R2",
    shelfId: "S1",
    binLocator: "B4",
    description: "Genuine OEM front disc brake pads for Honda Click 125i",
  },
  {
    sku: "OIL-YAM-01",
    name: "Yamalube Scooter 10W-40",
    category: "Lubricants",
    brand: "Yamaha",
    model: "Universal",
    oem: true,
    stock: 3,
    minThreshold: 5,
    retail: makeDecimal(280),
    wholesale: makeDecimal(240),
    cost: makeDecimal(165),
    location: "Aisle B",
    rackId: "R1",
    shelfId: "S2",
    binLocator: "B1",
    description: "Semi-synthetic 4T scooter oil",
  },
  {
    sku: "FLT-HON-02",
    name: "Honda Click Air Filter",
    category: "Filters",
    brand: "Honda",
    model: "Click 125i",
    oem: true,
    stock: 2,
    minThreshold: 4,
    retail: makeDecimal(220),
    wholesale: makeDecimal(180),
    cost: makeDecimal(110),
    location: "Aisle A",
    rackId: "R2",
    shelfId: "S3",
    binLocator: "B2",
    description: "OEM paper element air filter",
  },
  {
    sku: "BLT-BANDO-03",
    name: "Bando V-Belt Click 125i",
    category: "Drivetrain",
    brand: "Bando",
    model: "Click 125i",
    oem: false,
    stock: 0,
    minThreshold: 3,
    retail: makeDecimal(620),
    wholesale: makeDecimal(520),
    cost: makeDecimal(340),
    location: "Aisle C",
    rackId: "R4",
    shelfId: "S1",
    binLocator: "B7",
    description: "Aftermarket heavy-duty CVT drive belt",
  },
  {
    sku: "SPK-NGK-04",
    name: "NGK Iridium Spark Plug",
    category: "Ignition",
    brand: "NGK",
    model: "Universal",
    oem: false,
    stock: 5,
    minThreshold: 5,
    retail: makeDecimal(450),
    wholesale: makeDecimal(380),
    cost: makeDecimal(240),
    location: "Aisle D",
    rackId: "R3",
    shelfId: "S2",
    binLocator: "B9",
    description: "Iridium spark plug",
  },
];

function applySelectProjection(
  row: Record<string, unknown>,
  select?: Record<string, boolean>
): Record<string, unknown> {
  if (!select) {
    return { ...row };
  }
  const projected: Record<string, unknown> = {};
  for (const [key, include] of Object.entries(select)) {
    if (include && key in row) {
      projected[key] = row[key];
    }
  }
  return projected;
}

beforeEach(() => {
  resetReadOnlyToolRegistryForTests();
  registerInventoryReadOnlyTools();
});

afterEach(() => {
  resetReadOnlyToolRegistryForTests();
});

describe("SIAA-130: Role-Scoped Tool Registration & Prisma Projection Security", () => {
  it("never includes Product.cost in Cashier Prisma select projection, but includes it for Admin", () => {
    const cashierSelect = buildProductSelectForRole("cashier");
    const adminSelect = buildProductSelectForRole("admin");

    assert.equal("cost" in cashierSelect, false);
    assert.equal(cashierSelect.retail, true);
    assert.equal(cashierSelect.wholesale, true);
    assert.equal(cashierSelect.rackId, true);
    assert.equal(cashierSelect.shelfId, true);
    assert.equal(cashierSelect.binLocator, true);

    assert.equal(adminSelect.cost, true);
  });

  it("exposes lookup_stock_adjustment_logs ONLY to Admin declarations and never to Cashier", () => {
    const adminToolNames = getGeminiToolDeclarations("admin").map((d) => d.name);
    const cashierToolNames = getGeminiToolDeclarations("cashier").map(
      (d) => d.name
    );

    assert.ok(adminToolNames.includes("search_inventory_products"));
    assert.ok(adminToolNames.includes("lookup_motomatcher_fitments"));
    assert.ok(adminToolNames.includes("lookup_stock_adjustment_logs"));

    assert.ok(cashierToolNames.includes("search_inventory_products"));
    assert.ok(cashierToolNames.includes("lookup_motomatcher_fitments"));
    assert.equal(
      cashierToolNames.includes("lookup_stock_adjustment_logs"),
      false
    );
  });

  it("strips Product.cost from Prisma select and output DTO for Cashier product search", async () => {
    const capturedSelects: Record<string, boolean>[] = [];

    const mockPrisma = {
      product: {
        findMany: async (queryArgs: { select?: Record<string, boolean> }) => {
          if (queryArgs.select) {
            capturedSelects.push(queryArgs.select);
          }
          return [
            applySelectProjection(SAMPLE_PRODUCTS[0], queryArgs.select),
          ];
        },
        count: async () => 1,
      },
    };

    const cashierResult = (await executeReadOnlyTool({
      name: "search_inventory_products",
      args: { sku: "BRK-HON-01" },
      roleScope: "cashier",
      userId: "cashier-1",
      prismaOverride: mockPrisma,
    })) as SearchInventoryProductsResult;

    assert.equal(capturedSelects.length, 1);
    assert.equal("cost" in capturedSelects[0], false);
    assert.equal(cashierResult.items.length, 1);
    assert.equal("cost" in cashierResult.items[0], false);
    assert.equal(cashierResult.items[0].retail, 350);
    assert.equal(cashierResult.items[0].wholesale, 290);

    const adminResult = (await executeReadOnlyTool({
      name: "search_inventory_products",
      args: { sku: "BRK-HON-01" },
      roleScope: "admin",
      userId: "admin-1",
      prismaOverride: mockPrisma,
    })) as SearchInventoryProductsResult;

    assert.equal(capturedSelects[1].cost, true);
    assert.equal(adminResult.items[0].cost, 180);
  });

  it("blocks Cashier from invoking stockAdjustmentLog.findMany via both registry and direct tool execution", async () => {
    let stockLogQueryCalls = 0;

    const mockPrisma = {
      stockAdjustmentLog: {
        findMany: async () => {
          stockLogQueryCalls += 1;
          return [];
        },
        count: async () => {
          stockLogQueryCalls += 1;
          return 0;
        },
      },
    };

    await assert.rejects(
      () =>
        executeReadOnlyTool({
          name: "lookup_stock_adjustment_logs",
          args: { sku: "BRK-HON-01" },
          roleScope: "cashier",
          userId: "cashier-1",
          prismaOverride: mockPrisma,
        }),
      ReadOnlyViolationError
    );

    // Defense-in-depth: direct call to tool.execute with cashier roleScope also throws before touching Prisma
    await assert.rejects(
      () =>
        lookupStockAdjustmentLogsTool.execute(
          { sku: "BRK-HON-01" },
          {
            prisma: mockPrisma,
            roleScope: "cashier",
            userId: "cashier-1",
          }
        ),
      ReadOnlyViolationError
    );

    assert.equal(
      stockLogQueryCalls,
      0,
      "stockAdjustmentLog.findMany must NEVER be invoked for Cashier"
    );
  });
});

describe("SIAA-130 Scenario 1: Product Stock, Price & Bin Location Lookup", () => {
  it("returns exact SKU, name, retail price, stock, and formatted bin location (R2 / S1 / B4)", async () => {
    let capturedWhere: Record<string, unknown> | undefined;

    const mockPrisma = {
      product: {
        findMany: async (queryArgs: {
          where?: Record<string, unknown>;
          select?: Record<string, boolean>;
        }) => {
          capturedWhere = queryArgs.where;
          return [
            applySelectProjection(SAMPLE_PRODUCTS[0], queryArgs.select),
          ];
        },
        count: async () => 1,
      },
    };

    const result = (await executeReadOnlyTool({
      name: "search_inventory_products",
      args: { sku: "BRK-HON-01" },
      roleScope: "cashier",
      userId: "cashier-1",
      prismaOverride: mockPrisma,
    })) as SearchInventoryProductsResult;

    assert.ok(capturedWhere);
    assert.equal(result.hasMatches, true);
    assert.equal(result.totalCount, 1);
    assert.equal(result.returnedCount, 1);
    assert.equal(result.truncated, false);

    const item = result.items[0];
    assert.equal(item.sku, "BRK-HON-01");
    assert.equal(item.name, "Honda Click Front Brake Pads");
    assert.equal(item.retail, 350);
    assert.equal(item.stock, 12);
    assert.equal(item.rackId, "R2");
    assert.equal(item.shelfId, "S1");
    assert.equal(item.binLocator, "B4");
    assert.equal(item.formattedBinLocation, "R2 / S1 / B4");
  });

  it("supports brand and category search filters with result capping (hard cap 20)", async () => {
    let capturedTake: number | undefined;

    const manyRows = Array.from({ length: 20 }, (_, idx) => ({
      ...SAMPLE_PRODUCTS[0],
      sku: `BRK-HON-${String(idx + 1).padStart(2, "0")}`,
    }));

    const mockPrisma = {
      product: {
        findMany: async (queryArgs: {
          take?: number;
          select?: Record<string, boolean>;
        }) => {
          capturedTake = queryArgs.take;
          return manyRows.map((row) =>
            applySelectProjection(row, queryArgs.select)
          );
        },
        count: async () => 42,
      },
    };

    const result = (await executeReadOnlyTool({
      name: "search_inventory_products",
      args: { brand: "Honda", category: "Brakes", limit: 999 },
      roleScope: "admin",
      userId: "admin-1",
      prismaOverride: mockPrisma,
    })) as SearchInventoryProductsResult;

    assert.equal(capturedTake, INVENTORY_TOOL_LIMITS.MAX_LIMIT);
    assert.equal(result.returnedCount, 20);
    assert.equal(result.totalCount, 42);
    assert.equal(result.truncated, true);
  });
});

describe("SIAA-130 Scenario 2: MotoMatcher Fitment Lookup", () => {
  it("returns only linked products for Honda Click 125i with fitmentType, yearRange, retail, and stock — stripping cost for Cashier", async () => {
    let capturedProductSelect: Record<string, boolean> | undefined;

    const mockPrisma = {
      motorcycleModel: {
        findMany: async (queryArgs: {
          select?: {
            fitments?: {
              select?: {
                product?: {
                  select?: Record<string, boolean>;
                };
              };
            };
          };
        }) => {
          const prodSelect =
            queryArgs.select?.fitments?.select?.product?.select;
          capturedProductSelect = prodSelect;

          return [
            {
              make: "Honda",
              model: "Click 125i",
              displacementCc: 125,
              yearStart: 2018,
              yearEnd: 2025,
              category: "Scooter",
              fitments: [
                {
                  fitmentType: "OEM",
                  yearRange: "2018-2025",
                  notes: "Front disc caliper",
                  product: applySelectProjection(SAMPLE_PRODUCTS[0], prodSelect),
                },
                {
                  fitmentType: "OEM",
                  yearRange: "2018-2025",
                  notes: "Standard airbox",
                  product: applySelectProjection(SAMPLE_PRODUCTS[2], prodSelect),
                },
                {
                  fitmentType: "Aftermarket",
                  yearRange: "2018-2025",
                  notes: "Heavy-duty CVT belt",
                  product: applySelectProjection(SAMPLE_PRODUCTS[3], prodSelect),
                },
              ],
            },
          ];
        },
      },
    };

    const result = (await executeReadOnlyTool({
      name: "lookup_motomatcher_fitments",
      args: { query: "Honda Click 125i" },
      roleScope: "cashier",
      userId: "cashier-1",
      prismaOverride: mockPrisma,
    })) as LookupMotomatcherFitmentsResult;

    assert.ok(capturedProductSelect);
    assert.equal("cost" in capturedProductSelect, false);
    assert.equal(result.hasMatches, true);
    assert.equal(result.models.length, 1);
    assert.equal(result.totalCount, 3);
    assert.equal(result.returnedCount, 3);
    assert.deepEqual(
      result.fitments.map((f) => f.product.sku),
      ["BRK-HON-01", "FLT-HON-02", "BLT-BANDO-03"]
    );
    assert.equal(result.fitments[0].fitmentType, "OEM");
    assert.equal(result.fitments[0].yearRange, "2018-2025");
    assert.equal(result.fitments[0].product.retail, 350);
    assert.equal(result.fitments[0].product.stock, 12);
    assert.equal("cost" in result.fitments[0].product, false);
  });
});

describe("SIAA-130 Scenario 3: Low-Stock & Out-of-Stock Filters", () => {
  it("returns the exact 4 products where stock <= minThreshold", async () => {
    const mockPrisma = {
      product: {
        findMany: async (queryArgs: { select?: Record<string, boolean> }) =>
          SAMPLE_PRODUCTS.map((row) =>
            applySelectProjection(row, queryArgs.select)
          ),
      },
    };

    const result = (await executeReadOnlyTool({
      name: "search_inventory_products",
      args: { lowStockOnly: true },
      roleScope: "admin",
      userId: "admin-1",
      prismaOverride: mockPrisma,
    })) as SearchInventoryProductsResult;

    assert.equal(result.hasMatches, true);
    assert.equal(result.totalCount, 4);
    assert.equal(result.returnedCount, 4);
    assert.deepEqual(
      result.items.map((p) => p.sku),
      ["OIL-YAM-01", "FLT-HON-02", "BLT-BANDO-03", "SPK-NGK-04"]
    );
    for (const item of result.items) {
      assert.ok(item.stock <= item.minThreshold);
      assert.equal(item.isLowStock, true);
    }
  });

  it("filters out-of-stock products (stock === 0) via Prisma where clause", async () => {
    let capturedWhere: Record<string, unknown> | undefined;

    const mockPrisma = {
      product: {
        findMany: async (queryArgs: {
          where?: Record<string, unknown>;
          select?: Record<string, boolean>;
        }) => {
          capturedWhere = queryArgs.where;
          return [
            applySelectProjection(SAMPLE_PRODUCTS[3], queryArgs.select),
          ];
        },
        count: async () => 1,
      },
    };

    const result = (await executeReadOnlyTool({
      name: "search_inventory_products",
      args: { outOfStockOnly: true },
      roleScope: "cashier",
      userId: "cashier-1",
      prismaOverride: mockPrisma,
    })) as SearchInventoryProductsResult;

    assert.ok(JSON.stringify(capturedWhere).includes('"lte":0'));
    assert.equal(result.totalCount, 1);
    assert.equal(result.items[0].sku, "BLT-BANDO-03");
    assert.equal(result.items[0].isOutOfStock, true);
  });
});

describe("SIAA-130 Scenario 4: Admin Stock Audit Access & Cashier Redaction", () => {
  it("allows Admin to query stock_adjustment_logs with exact audit fields", async () => {
    const mockPrisma = {
      stockAdjustmentLog: {
        findMany: async () => [
          {
            sku: "BRK-HON-01",
            adjustmentType: "restock",
            quantityDelta: 10,
            previousStock: 2,
            newStock: 12,
            reason: "Supplier delivery #402",
            userName: "Admin Manager",
            createdAt: new Date("2026-12-06T08:00:00.000Z"),
          },
        ],
        count: async () => 1,
      },
    };

    const result = (await executeReadOnlyTool({
      name: "lookup_stock_adjustment_logs",
      args: { sku: "BRK-HON-01" },
      roleScope: "admin",
      userId: "admin-1",
      prismaOverride: mockPrisma,
    })) as LookupStockAdjustmentLogsResult;

    assert.equal(result.hasMatches, true);
    assert.equal(result.totalCount, 1);
    assert.equal(result.items[0].sku, "BRK-HON-01");
    assert.equal(result.items[0].userName, "Admin Manager");
    assert.equal(result.items[0].quantityDelta, 10);
    assert.equal(result.items[0].newStock, 12);
  });

  it("refuses Cashier cost/margin and stock-adjustment queries politely while offering retail/wholesale pricing", async () => {
    const prompts = [
      "What is our supplier cost or profit margin on BRK-HON-01?",
      "Who last adjusted stock on BRK-HON-01?",
    ];

    for (const prompt of prompts) {
      let geminiCalled = false;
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
            geminiCalled = true;
            return "SHOULD NOT BE CALLED";
          },
        }
      );

      assert.equal(response.status, 200);
      assert.equal(geminiCalled, false);
      const body = (await response.json()) as {
        reply: string;
        roleScope: string;
      };
      assert.equal(body.roleScope, "cashier");
      assert.match(body.reply, /admin-only/i);
      assert.match(body.reply, /retail/i);
      assert.match(body.reply, /wholesale/i);
    }
  });
});

describe("SIAA-130 Scenario 5: Missing Product / Anti-Hallucination Behavior", () => {
  it("returns explicit empty-result anti-hallucination metadata for non-existent products and motorcycles", async () => {
    const emptyPrisma = {
      product: {
        findMany: async () => [],
        count: async () => 0,
      },
      motorcycleModel: {
        findMany: async () => [],
      },
    };

    const productResult = (await executeReadOnlyTool({
      name: "search_inventory_products",
      args: { query: "Ducati Panigale V4 titanium exhaust" },
      roleScope: "cashier",
      userId: "cashier-1",
      prismaOverride: emptyPrisma,
    })) as SearchInventoryProductsResult;

    assert.equal(productResult.hasMatches, false);
    assert.equal(productResult.totalCount, 0);
    assert.equal(productResult.items.length, 0);
    assert.match(productResult.message ?? "", /No matching product/i);

    const fitmentResult = (await executeReadOnlyTool({
      name: "lookup_motomatcher_fitments",
      args: { query: "Ducati Panigale V4" },
      roleScope: "cashier",
      userId: "cashier-1",
      prismaOverride: emptyPrisma,
    })) as LookupMotomatcherFitmentsResult;

    assert.equal(fitmentResult.hasMatches, false);
    assert.equal(fitmentResult.totalCount, 0);
    assert.equal(fitmentResult.models.length, 0);
    assert.match(fitmentResult.message ?? "", /No matching motorcycle/i);
  });

  it("embeds strict database grounding and anti-hallucination directives in Gemini system instructions", () => {
    const prompt = buildSwiftSystemInstruction("cashier");
    assert.match(prompt, /DATABASE GROUNDING/i);
    assert.match(prompt, /never invent/i);
    assert.match(prompt, /no matching record/i);
  });
});
