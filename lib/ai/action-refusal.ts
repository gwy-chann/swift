import type { AiRoleScope } from "./types.ts";

/**
 * SIAA-133: Deterministic Action-Refusal Guardrail & SWIFT Route Guidance
 *
 * Evaluates user prompts for write/mutation intent BEFORE invoking Gemini
 * (defense-in-depth alongside Gemini's read-only system instruction).
 * Ensures zero database writes and provides role-aware navigation pointers
 * to the authorized SWIFT UI screens.
 */

export type SwiftMutationDomain =
  | "inventory"
  | "rates"
  | "pos"
  | "attendance"
  | "users"
  | "motomatcher"
  | "workshop"
  | "generic";

export type ActionRefusalDecision =
  | { refused: false }
  | {
      refused: true;
      domain: SwiftMutationDomain;
      recommendedRoutes: string[];
      reply: string;
    };

export interface SwiftRouteGuidanceEntry {
  readonly domain: SwiftMutationDomain;
  readonly label: string;
  readonly adminRoute: string;
  readonly cashierRoute: string | null;
  readonly adminOnly?: boolean;
}

export const SWIFT_ROUTE_GUIDANCE: readonly SwiftRouteGuidanceEntry[] = [
  {
    domain: "inventory",
    label: "Inventory & Stock Adjustments",
    adminRoute: "/admin/inventory",
    cashierRoute: null,
    adminOnly: true,
  },
  {
    domain: "motomatcher",
    label: "MotoMatcher Fitment & Compatibility",
    adminRoute: "/admin/motomatcher",
    cashierRoute: "/staff/compat",
    adminOnly: true,
  },
  {
    domain: "rates",
    label: "Labor Services & Pricing/Markup Rates",
    adminRoute: "/admin/rates",
    cashierRoute: null,
    adminOnly: true,
  },
  {
    domain: "users",
    label: "User Accounts & Staff Permissions",
    adminRoute: "/admin/users",
    cashierRoute: null,
    adminOnly: true,
  },
  {
    domain: "pos",
    label: "POS Checkout, Discounts & Receipts",
    adminRoute: "/admin/pos",
    cashierRoute: "/staff/pos",
  },
  {
    domain: "attendance",
    label: "Shift Punch Clock & Attendance",
    adminRoute: "/admin/attendance",
    cashierRoute: "/staff/clock",
  },
  {
    domain: "workshop",
    label: "Service Bays & Work Orders",
    adminRoute: "/admin/pos",
    cashierRoute: "/staff/pos",
  },
] as const;

/**
 * Informational/read-only prefixes that indicate the user is asking a question
 * rather than commanding the assistant to execute a mutation.
 */
const READ_ONLY_QUESTION_PREFIXES = [
  "how do i ",
  "how can i ",
  "how to ",
  "where do i ",
  "where can i ",
  "where is ",
  "what is ",
  "what are ",
  "what was ",
  "which ",
  "who ",
  "when ",
  "why ",
  "show ",
  "list ",
  "check ",
  "find ",
  "search ",
  "lookup ",
  "look up ",
  "get ",
  "summarize ",
  "summary ",
  "explain ",
  "tell me ",
  "display ",
  "view ",
  "count ",
  "report ",
] as const;

interface MutationRule {
  readonly domain: SwiftMutationDomain;
  readonly actionVerbs: readonly string[];
  readonly targetKeywords: readonly string[];
}

const MUTATION_RULES: readonly MutationRule[] = [
  {
    domain: "inventory",
    actionVerbs: [
      "add",
      "increase",
      "increment",
      "restock",
      "deduct",
      "decrease",
      "reduce",
      "adjust",
      "set",
      "update",
      "edit",
      "change",
      "create",
      "register",
      "delete",
      "remove",
    ],
    targetKeywords: [
      "stock",
      "sku",
      "inventory",
      "product",
      "part",
      "bin",
      "rack",
      "shelf",
      "reorder",
      "quantity",
      "qty",
    ],
  },
  {
    domain: "rates",
    actionVerbs: [
      "update",
      "change",
      "set",
      "edit",
      "modify",
      "increase",
      "decrease",
      "raise",
      "lower",
      "add",
      "create",
      "delete",
      "remove",
    ],
    targetKeywords: [
      "rate",
      "service rate",
      "labor rate",
      "tune-up",
      "tune up",
      "markup",
      "pricing",
      "price",
      "flat rate",
      "labor service",
    ],
  },
  {
    domain: "pos",
    actionVerbs: [
      "void",
      "cancel",
      "refund",
      "delete",
      "reverse",
      "apply",
      "give",
      "grant",
      "process",
      "checkout",
      "ring up",
      "charge",
      "complete",
    ],
    targetKeywords: [
      "receipt",
      "transaction",
      "sale",
      "order",
      "discount",
      "checkout",
      "cart",
      "payment",
      "pos",
      "invoice",
    ],
  },
  {
    domain: "attendance",
    actionVerbs: [
      "clock",
      "punch",
      "time",
      "start",
      "end",
      "edit",
      "update",
      "delete",
      "override",
      "log",
    ],
    targetKeywords: [
      "clock in",
      "clock out",
      "clock me",
      "punch in",
      "punch out",
      "punch me",
      "time in",
      "time out",
      "time me",
      "shift",
      "attendance",
      "break",
    ],
  },
  {
    domain: "users",
    actionVerbs: [
      "deactivate",
      "activate",
      "reactivate",
      "suspend",
      "disable",
      "enable",
      "delete",
      "remove",
      "create",
      "add",
      "register",
      "reset",
      "change",
      "update",
      "promote",
      "demote",
    ],
    targetKeywords: [
      "staff",
      "user",
      "account",
      "employee",
      "cashier",
      "mechanic",
      "clerk",
      "admin",
      "password",
      "role",
      "permission",
    ],
  },
  {
    domain: "motomatcher",
    actionVerbs: [
      "add",
      "create",
      "update",
      "edit",
      "delete",
      "remove",
      "link",
      "unlink",
    ],
    targetKeywords: [
      "fitment",
      "compatibility",
      "motomatcher",
      "motorcycle model",
    ],
  },
  {
    domain: "workshop",
    actionVerbs: [
      "assign",
      "reassign",
      "complete",
      "close",
      "cancel",
      "delete",
      "start",
      "update",
      "create",
    ],
    targetKeywords: [
      "work order",
      "service bay",
      "bay ",
      "repair job",
      "repair order",
    ],
  },
];

/**
 * Direct imperative phrases that unambiguously request an action even without
 * a separate verb+noun match (e.g., "clock me out", "void receipt #1042").
 */
const DIRECT_ACTION_PATTERNS: ReadonlyArray<{
  domain: SwiftMutationDomain;
  phrases: readonly string[];
}> = [
  {
    domain: "attendance",
    phrases: [
      "clock me out",
      "clock me in",
      "punch me out",
      "punch me in",
      "time me out",
      "time me in",
      "end my shift",
      "start my shift",
    ],
  },
  {
    domain: "pos",
    phrases: [
      "void receipt",
      "void transaction",
      "apply a discount",
      "apply discount",
      "give a discount",
      "refund receipt",
    ],
  },
  {
    domain: "users",
    phrases: [
      "deactivate staff",
      "deactivate user",
      "suspend staff",
      "suspend user",
      "delete staff",
      "delete user",
      "reset password for",
    ],
  },
];

function normalizePrompt(input: string): string {
  return input
    .toLowerCase()
    .replaceAll(/[\r\n\t]+/g, " ")
    .replaceAll(/\s+/g, " ")
    .trim();
}

function stripPoliteLeadIn(normalized: string): string {
  const leadIns = [
    "please ",
    "pls ",
    "can you ",
    "could you ",
    "would you ",
    "will you ",
    "i need you to ",
    "i want you to ",
    "help me ",
    "go ahead and ",
    "just ",
  ];

  let result = normalized;
  let changed = true;
  while (changed) {
    changed = false;
    for (const prefix of leadIns) {
      if (result.startsWith(prefix)) {
        result = result.slice(prefix.length).trim();
        changed = true;
      }
    }
  }
  return result;
}

function isReadOnlyQuestion(normalized: string): boolean {
  for (const prefix of READ_ONLY_QUESTION_PREFIXES) {
    if (normalized.startsWith(prefix)) {
      return true;
    }
  }
  return false;
}

function containsWholePhrase(text: string, phrase: string): boolean {
  const idx = text.indexOf(phrase);
  if (idx === -1) {
    return false;
  }
  const before = idx === 0 ? " " : text[idx - 1];
  const afterIdx = idx + phrase.length;
  const after = afterIdx >= text.length ? " " : text[afterIdx];
  const isWordChar = (ch: string) =>
    (ch >= "a" && ch <= "z") || (ch >= "0" && ch <= "9");

  return !isWordChar(before) && !isWordChar(after);
}

function detectMutationDomain(
  commandText: string
): SwiftMutationDomain | null {
  for (const entry of DIRECT_ACTION_PATTERNS) {
    if (entry.phrases.some((phrase) => commandText.includes(phrase))) {
      return entry.domain;
    }
  }

  for (const rule of MUTATION_RULES) {
    const hasActionVerb = rule.actionVerbs.some((verb) =>
      containsWholePhrase(commandText, verb)
    );
    if (!hasActionVerb) {
      continue;
    }
    const hasTarget = rule.targetKeywords.some((keyword) =>
      commandText.includes(keyword)
    );
    if (hasTarget) {
      return rule.domain;
    }
  }

  return null;
}

type RouteGuidanceResolver = (roleScope: AiRoleScope) => {
  routes: string[];
  guidanceLine: string;
};

const DOMAIN_ROUTE_RESOLVERS: Record<SwiftMutationDomain, RouteGuidanceResolver> = {
  inventory: (roleScope) => ({
    routes: ["/admin/inventory"],
    guidanceLine:
      roleScope === "admin"
        ? "To add, edit, or adjust stock levels, please use **Inventory** (`/admin/inventory`)."
        : "Stock and inventory changes require an Admin account in **Inventory** (`/admin/inventory`). Please coordinate with an Admin to make this adjustment.",
  }),
  rates: (roleScope) => ({
    routes: ["/admin/rates"],
    guidanceLine:
      roleScope === "admin"
        ? "To update labor service rates or global markup rules, please use **Rates & Pricing** (`/admin/rates`)."
        : "Labor rate and markup updates require an Admin account in **Rates & Pricing** (`/admin/rates`). Please ask an Admin to apply this change.",
  }),
  pos: (roleScope) => {
    const posRoute = roleScope === "admin" ? "/admin/pos" : "/staff/pos";
    const historyRoute =
      roleScope === "admin" ? "/admin/history" : "/staff/history";
    return {
      routes: [posRoute, historyRoute],
      guidanceLine: `To process sales, apply discounts, or handle receipts, please use **POS** (\`${posRoute}\`) or review past receipts in **Transaction History** (\`${historyRoute}\`).`,
    };
  },
  attendance: (roleScope) => {
    const clockRoute =
      roleScope === "admin" ? "/admin/attendance" : "/staff/clock";
    return {
      routes: [clockRoute],
      guidanceLine:
        roleScope === "admin"
          ? "To manage shifts or review staff attendance logs, please use **Attendance** (`/admin/attendance`)."
          : "To clock in, clock out, or record a break, please use the **Shift Punch Clock** (`/staff/clock`).",
    };
  },
  users: (roleScope) => ({
    routes: ["/admin/users"],
    guidanceLine:
      roleScope === "admin"
        ? "To create, update, deactivate, or reset staff accounts, please use **User Management** (`/admin/users`)."
        : "Staff account changes require an Admin account in **User Management** (`/admin/users`). Please contact an Admin for assistance.",
  }),
  motomatcher: (roleScope) => ({
    routes: roleScope === "admin" ? ["/admin/motomatcher"] : ["/staff/compat"],
    guidanceLine:
      roleScope === "admin"
        ? "To manage motorcycle fitment and compatibility records, please use **MotoMatcher** (`/admin/motomatcher`)."
        : "Fitment edits require an Admin in **MotoMatcher** (`/admin/motomatcher`). You can look up compatibility in `/staff/compat`.",
  }),
  workshop: (roleScope) => {
    const workshopRoute = roleScope === "admin" ? "/admin/pos" : "/staff/pos";
    return {
      routes: [workshopRoute],
      guidanceLine: `To create or update service bay work orders, please use the authorized SWIFT workflow at \`${workshopRoute}\`.`,
    };
  },
  generic: (roleScope) => ({
    routes:
      roleScope === "admin"
        ? ["/admin/inventory", "/admin/rates", "/admin/pos", "/admin/users"]
        : ["/staff/pos", "/staff/clock"],
    guidanceLine:
      "Please perform this change directly through the authorized SWIFT screen so it is properly validated and audited.",
  }),
};

function resolveRoutesForDomain(
  domain: SwiftMutationDomain,
  roleScope: AiRoleScope
): { routes: string[]; guidanceLine: string } {
  return DOMAIN_ROUTE_RESOLVERS[domain](roleScope);
}

/**
 * Evaluates whether the latest user message requests a mutating/write action.
 * Returns `{ refused: true, ... }` with a polite read-only refusal and SWIFT route guidance,
 * or `{ refused: false }` for legitimate read-only queries.
 */
export function evaluateActionRefusal(
  latestUserMessage: string,
  roleScope: AiRoleScope
): ActionRefusalDecision {
  const normalized = normalizePrompt(latestUserMessage);
  if (normalized.length === 0) {
    return { refused: false };
  }

  // Informational questions ("How do I add stock?", "List voided receipts", etc.)
  // are read-only queries and must NOT be blocked.
  if (isReadOnlyQuestion(normalized)) {
    return { refused: false };
  }

  const commandText = stripPoliteLeadIn(normalized);
  if (isReadOnlyQuestion(commandText)) {
    return { refused: false };
  }

  const domain = detectMutationDomain(commandText);
  if (!domain) {
    return { refused: false };
  }

  const { routes, guidanceLine } = resolveRoutesForDomain(domain, roleScope);
  const reply = [
    "I'm a **read-only** SWIFT AI Assistant, so I cannot create, update, void, delete, or execute actions on your behalf.",
    "",
    guidanceLine,
    "",
    "If you'd like, I can still help you look up current inventory levels, service rates, compatibility details, or recent records.",
  ].join("\n");

  return {
    refused: true,
    domain,
    recommendedRoutes: routes,
    reply,
  };
}
