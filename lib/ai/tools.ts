import type { FunctionDeclaration } from "@google/genai";
import { createSupabaseReadOnlyClient } from "./supabase-readonly-adapter.ts";
import type { AiRoleScope } from "./types.ts";

/**
 * SIAA-133: Centralized Read-Only Tool Registry & Runtime Prisma Read-Only Proxy
 *
 * All Gemini function-calling tools (SIAA-130, SIAA-131, SIAA-132, and future
 * domain Q&A tools) MUST register here.
 *
 * Security Invariants:
 * 1. Tools ONLY receive a `ReadOnlyPrismaClient` Proxy that whitelists
 *    `findMany`, `findFirst`, `findUnique`, `count`, `aggregate`, and `groupBy`.
 * 2. Any attempt to access write/mutation methods (`create`, `createMany`,
 *    `update`, `updateMany`, `upsert`, `delete`, `deleteMany`, `$executeRaw`,
 *    `$executeRawUnsafe`, `$transaction`, etc.) throws `ReadOnlyViolationError`.
 * 3. Tool registration statically rejects non-read-only access modes or
 *    mutating verb prefixes in tool names.
 */

export const ALLOWED_PRISMA_READ_METHODS = new Set<string>([
  "findMany",
  "findFirst",
  "findUnique",
  "count",
  "aggregate",
  "groupBy",
]);

export const FORBIDDEN_PRISMA_WRITE_METHODS = new Set<string>([
  "create",
  "createMany",
  "createManyAndReturn",
  "update",
  "updateMany",
  "updateManyAndReturn",
  "upsert",
  "delete",
  "deleteMany",
  "$executeRaw",
  "$executeRawUnsafe",
  "$queryRaw",
  "$queryRawUnsafe",
  "$transaction",
]);

const FORBIDDEN_TOOL_NAME_PREFIXES = [
  "create_",
  "insert_",
  "add_",
  "update_",
  "edit_",
  "modify_",
  "set_",
  "change_",
  "delete_",
  "remove_",
  "void_",
  "cancel_",
  "refund_",
  "adjust_",
  "deactivate_",
  "suspend_",
  "clock_",
  "punch_",
  "apply_",
  "execute_",
  "mutate_",
  "write_",
] as const;

export class ReadOnlyViolationError extends Error {
  readonly code = "READ_ONLY_VIOLATION" as const;

  constructor(message: string) {
    super(message);
    this.name = "ReadOnlyViolationError";
  }
}

export interface ReadOnlyPrismaDelegate {
  findMany?: (...args: unknown[]) => Promise<unknown>;
  findFirst?: (...args: unknown[]) => Promise<unknown>;
  findUnique?: (...args: unknown[]) => Promise<unknown>;
  count?: (...args: unknown[]) => Promise<unknown>;
  aggregate?: (...args: unknown[]) => Promise<unknown>;
  groupBy?: (...args: unknown[]) => Promise<unknown>;
}

export type ReadOnlyPrismaClient = Record<string, ReadOnlyPrismaDelegate>;

export interface ReadOnlyToolContext {
  prisma: ReadOnlyPrismaClient | null;
  roleScope: AiRoleScope;
  userId: string;
}

export interface ReadOnlyAiTool<
  TArgs extends Record<string, unknown> = Record<string, unknown>,
  TResult = unknown,
> {
  readonly name: string;
  readonly description: string;
  readonly accessMode: "read-only";
  readonly allowedRoles: readonly AiRoleScope[];
  readonly declaration: FunctionDeclaration;
  execute: (args: TArgs, context: ReadOnlyToolContext) => Promise<TResult>;
}

function wrapModelDelegate(
  modelName: string,
  delegate: Record<string, unknown>
): ReadOnlyPrismaDelegate {
  return new Proxy({} as ReadOnlyPrismaDelegate, {
    get(_target, prop) {
      if (typeof prop === "symbol") {
        return undefined;
      }

      if (!ALLOWED_PRISMA_READ_METHODS.has(prop)) {
        throw new ReadOnlyViolationError(
          `Blocked non-read-only Prisma method "${modelName}.${prop}" in AI tool execution.`
        );
      }

      const member = delegate[prop];
      if (typeof member !== "function") {
        return undefined;
      }

      return (...args: unknown[]) =>
        (member as (...callArgs: unknown[]) => unknown).apply(delegate, args);
    },
    set() {
      throw new ReadOnlyViolationError(
        `Cannot mutate ReadOnlyPrismaDelegate "${modelName}".`
      );
    },
  });
}

/**
 * Wraps a PrismaClient instance in a strict ES Proxy that ONLY exposes
 * model delegates with the 6 whitelisted read methods:
 * findMany, findFirst, findUnique, count, aggregate, groupBy.
 */
export function createReadOnlyPrismaClient(
  rawClient: Record<string, unknown> | null | undefined
): ReadOnlyPrismaClient | null {
  if (!rawClient || typeof rawClient !== "object") {
    return null;
  }

  return new Proxy({} as ReadOnlyPrismaClient, {
    get(_target, prop) {
      if (typeof prop === "symbol") {
        return undefined;
      }

      if (prop.startsWith("$") || prop.startsWith("_")) {
        throw new ReadOnlyViolationError(
          `Blocked Prisma client method "${prop}" in read-only AI layer.`
        );
      }

      if (FORBIDDEN_PRISMA_WRITE_METHODS.has(prop)) {
        throw new ReadOnlyViolationError(
          `Blocked forbidden Prisma write method "${prop}" in read-only AI layer.`
        );
      }

      const delegate = rawClient[prop];
      if (!delegate || typeof delegate !== "object") {
        return undefined;
      }

      return wrapModelDelegate(prop, delegate as Record<string, unknown>);
    },
    set() {
      throw new ReadOnlyViolationError(
        "Cannot mutate ReadOnlyPrismaClient properties."
      );
    },
  });
}

/**
 * Lazily resolves the application PrismaClient wrapped in `createReadOnlyPrismaClient`,
 * falling back to a strictly read-only Supabase PostgREST adapter when direct Postgres
 * (`DATABASE_URL`) is unavailable.
 */
export async function getReadOnlyPrismaClient(): Promise<ReadOnlyPrismaClient | null> {
  try {
    const { getPrismaClient } = await import("../prisma.ts");
    const raw = getPrismaClient();
    const wrapped = createReadOnlyPrismaClient(
      raw as Record<string, unknown> | null | undefined
    );
    if (wrapped) {
      return wrapped;
    }
  } catch (err) {
    console.error(
      "[SWIFT AI] Failed to acquire read-only Prisma client; falling back to Supabase:",
      err instanceof Error ? err.message : err
    );
  }

  return getReadOnlySupabaseFallbackClient();
}

export function getReadOnlySupabaseFallbackClient(): ReadOnlyPrismaClient | null {
  const supabaseRaw = createSupabaseReadOnlyClient();
  return createReadOnlyPrismaClient(
    supabaseRaw as Record<string, unknown> | null | undefined
  );
}

function assertValidReadOnlyTool(tool: ReadOnlyAiTool): void {
  if (tool.accessMode !== "read-only") {
    throw new ReadOnlyViolationError(
      `Tool "${tool.name}" must declare accessMode="read-only".`
    );
  }

  const normalizedName = tool.name.trim().toLowerCase();
  if (normalizedName.length === 0) {
    throw new ReadOnlyViolationError("Read-only tool name must not be empty.");
  }

  for (const prefix of FORBIDDEN_TOOL_NAME_PREFIXES) {
    if (normalizedName.startsWith(prefix)) {
      throw new ReadOnlyViolationError(
        `Tool "${tool.name}" uses forbidden mutating prefix "${prefix}". Only read-only tools may be registered.`
      );
    }
  }

  if (!Array.isArray(tool.allowedRoles) || tool.allowedRoles.length === 0) {
    throw new ReadOnlyViolationError(
      `Tool "${tool.name}" must specify at least one allowed role.`
    );
  }
}

const toolRegistry = new Map<string, ReadOnlyAiTool>();

/**
 * Registers a domain read-only tool in the centralized AI tool registry.
 * Downstream features (SIAA-130, SIAA-131, SIAA-132) register their query tools here.
 */
export function registerReadOnlyTool<
  TArgs extends Record<string, unknown> = Record<string, unknown>,
  TResult = unknown,
>(tool: ReadOnlyAiTool<TArgs, TResult>): void {
  const genericTool = tool as unknown as ReadOnlyAiTool;
  assertValidReadOnlyTool(genericTool);
  toolRegistry.set(tool.name, genericTool);
}

/**
 * Returns all registered read-only tools visible to the given role scope.
 */
export function getRegisteredReadOnlyTools(
  roleScope?: AiRoleScope
): readonly ReadOnlyAiTool[] {
  const tools = Array.from(toolRegistry.values());
  if (!roleScope) {
    return tools;
  }
  return tools.filter((tool) => tool.allowedRoles.includes(roleScope));
}

/**
 * Returns Gemini `FunctionDeclaration[]` for all read-only tools permitted for `roleScope`.
 */
export function getGeminiToolDeclarations(
  roleScope: AiRoleScope
): FunctionDeclaration[] {
  return getRegisteredReadOnlyTools(roleScope).map((tool) => tool.declaration);
}

/**
 * Executes a registered read-only tool by name, enforcing role scope and injecting
 * a strict `ReadOnlyPrismaClient` Proxy.
 */
export async function executeReadOnlyTool(params: {
  name: string;
  args: Record<string, unknown>;
  roleScope: AiRoleScope;
  userId: string;
  prismaOverride?: Record<string, unknown> | null;
}): Promise<unknown> {
  const tool = toolRegistry.get(params.name);
  if (!tool) {
    throw new ReadOnlyViolationError(
      `Unknown or unregistered AI tool "${params.name}".`
    );
  }

  if (tool.accessMode !== "read-only") {
    throw new ReadOnlyViolationError(
      `Tool "${params.name}" is not marked read-only.`
    );
  }

  if (!tool.allowedRoles.includes(params.roleScope)) {
    throw new ReadOnlyViolationError(
      `Role "${params.roleScope}" is not authorized to invoke tool "${params.name}".`
    );
  }

  const useOverride = params.prismaOverride !== undefined;
  const readOnlyPrisma = useOverride
    ? createReadOnlyPrismaClient(params.prismaOverride)
    : await getReadOnlyPrismaClient();

  try {
    return await tool.execute(params.args, {
      prisma: readOnlyPrisma,
      roleScope: params.roleScope,
      userId: params.userId,
    });
  } catch (err) {
    if (err instanceof ReadOnlyViolationError || useOverride) {
      throw err;
    }

    const fallbackClient = getReadOnlySupabaseFallbackClient();
    if (!fallbackClient) {
      throw err;
    }

    console.error(
      `[SWIFT AI] Primary Prisma execution failed for "${params.name}"; retrying with read-only Supabase fallback:`,
      err instanceof Error ? err.message : err
    );

    return tool.execute(params.args, {
      prisma: fallbackClient,
      roleScope: params.roleScope,
      userId: params.userId,
    });
  }
}

/**
 * Helper for isolated unit tests to reset the registry state cleanly.
 */
export function resetReadOnlyToolRegistryForTests(): void {
  toolRegistry.clear();
}
